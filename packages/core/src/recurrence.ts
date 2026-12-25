import { RRuleTemporal } from "rrule-temporal";
import { Temporal, parseDate, parseLocalDateTime } from "./dates";

/**
 * A stored series (one `items` row). dtstart is local wall time in tzid.
 * All-day series are floating dates: they expand the same in every zone.
 */
export interface Series {
  id: string;
  allDay: boolean;
  dtstart: string;
  tzid: string;
  durationMinutes: number;
  rrule: string | null;
}

/** One `item_exceptions` row. occurrenceDate is the original local date. */
export interface SeriesException {
  occurrenceDate: string;
  cancelled: boolean;
  dtstart: string | null;
  durationMinutes: number | null;
  title: string | null;
  notes: string | null;
  location: string | null;
}

export interface Occurrence {
  seriesId: string;
  /** Original local date in the series zone: the key for entries and exceptions. */
  occurrenceDate: Temporal.PlainDate;
  allDay: boolean;
  start: Temporal.ZonedDateTime;
  end: Temporal.ZonedDateTime;
  /** Days covered when all-day (first..last, inclusive). */
  firstDay: Temporal.PlainDate;
  lastDay: Temporal.PlainDate;
  override: SeriesException | null;
}

/** Visible range: inclusive calendar dates as seen in the viewer's zone. */
export interface DateRange {
  from: Temporal.PlainDate;
  to: Temporal.PlainDate;
  timeZone: string;
}

const FLOATING_ZONE = "UTC";

function seriesZone(series: Pick<Series, "allDay" | "tzid">): string {
  return series.allDay ? FLOATING_ZONE : series.tzid;
}

function startOf(series: Pick<Series, "allDay" | "tzid" | "dtstart">): Temporal.ZonedDateTime {
  return parseLocalDateTime(series.dtstart).toZonedDateTime(seriesZone(series));
}

/**
 * Rules expand in wall-clock (floating) time and only then get the series
 * zone: a local time skipped by DST (02:30 on spring-forward day) becomes
 * 03:30 instead of vanishing, as RFC 5545 §3.3.5 asks. A UTC `UNTIL` is
 * read as wall time, which can shift the last day by the zone offset.
 */
const wall = (z: Temporal.ZonedDateTime) => z.toPlainDateTime().toZonedDateTime(FLOATING_ZONE);
const inZone = (series: Pick<Series, "allDay" | "tzid">) => (z: Temporal.ZonedDateTime) =>
  z.toPlainDateTime().toZonedDateTime(seriesZone(series));

function ruleFor(series: Series): RRuleTemporal | null {
  if (series.rrule === null) return null;
  return new RRuleTemporal({
    rruleString: series.rrule,
    dtstart: wall(startOf(series)),
    temporal: { ZonedDateTime: Temporal.ZonedDateTime },
  });
}

function durationOf(minutes: number, allDay: boolean): Temporal.Duration {
  // All-day items cover at least their own day.
  return Temporal.Duration.from({ minutes: allDay ? Math.max(minutes, 1440) : minutes });
}

function buildOccurrence(
  series: Series,
  occurrenceDate: Temporal.PlainDate,
  start: Temporal.ZonedDateTime,
  minutes: number,
  override: SeriesException | null,
): Occurrence {
  const end = start.add(durationOf(minutes, series.allDay));
  const lastInstant = Temporal.ZonedDateTime.compare(end, start) > 0 ? end.subtract({ nanoseconds: 1 }) : end;
  return {
    seriesId: series.id,
    occurrenceDate,
    allDay: series.allDay,
    start,
    end,
    firstDay: start.toPlainDate(),
    lastDay: lastInstant.toPlainDate(),
    override,
  };
}

function overlaps(occ: Occurrence, range: DateRange): boolean {
  if (occ.allDay) {
    return (
      Temporal.PlainDate.compare(occ.firstDay, range.to) <= 0 &&
      Temporal.PlainDate.compare(occ.lastDay, range.from) >= 0
    );
  }
  const rangeStart = range.from.toZonedDateTime({ timeZone: range.timeZone });
  const rangeEnd = range.to.add({ days: 1 }).toZonedDateTime({ timeZone: range.timeZone });
  const startsBeforeEnd = Temporal.ZonedDateTime.compare(occ.start, rangeEnd) < 0;
  const isInstant = Temporal.ZonedDateTime.compare(occ.end, occ.start) === 0;
  const endsAfterStart = isInstant
    ? Temporal.ZonedDateTime.compare(occ.start, rangeStart) >= 0
    : Temporal.ZonedDateTime.compare(occ.end, rangeStart) > 0;
  return startsBeforeEnd && endsAfterStart;
}

/**
 * Raw starts of the series in a padded window around the range. A rule that
 * can't be worked out ("5 times, every February 31st") counts as no rule: one
 * item like that must not take the whole agenda down.
 */
function startsAround(series: Series, range: DateRange): Temporal.ZonedDateTime[] {
  const first = startOf(series);
  if (series.rrule === null) return [first];
  const zone = seriesZone(series);
  // Pad by the duration (an occurrence can start before the range and end in
  // it) and by a day each side to absorb zone differences with the viewer.
  const padMinutes = durationOf(series.durationMinutes, series.allDay).total("minutes") + 1440;
  const after = range.from.subtract({ days: 1 }).toZonedDateTime({ timeZone: zone }).subtract({ minutes: padMinutes });
  const before = range.to.add({ days: 2 }).toZonedDateTime({ timeZone: zone });
  try {
    return (ruleFor(series)?.between(wall(after), wall(before), true) ?? []).map(inZone(series));
  } catch {
    return [first];
  }
}

/** Whether the series happens that day. */
export function occursOn(series: Series, date: Temporal.PlainDate): boolean {
  return startsAround(series, { from: date, to: date, timeZone: seriesZone(series) }).some((s) => s.toPlainDate().equals(date));
}

/**
 * Occurrences of a series visible in the range, with exceptions applied:
 * cancelled ones are dropped, moved/edited ones are replaced, and moved-in
 * occurrences whose original date is outside the range are included.
 * An exception outlives its day when the rule changes or a split is undone:
 * those are ignored.
 */
export function expandSeries(
  series: Series,
  range: DateRange,
  exceptions: readonly SeriesException[] = [],
): Occurrence[] {
  const byDate = new Map(exceptions.map((e) => [e.occurrenceDate, e]));
  const result = new Map<string, Occurrence>();

  for (const start of startsAround(series, range)) {
    const occurrenceDate = start.toPlainDate();
    const key = occurrenceDate.toString();
    const exception = byDate.get(key);
    if (exception?.cancelled) continue;
    const occ =
      exception === undefined
        ? buildOccurrence(series, occurrenceDate, start, series.durationMinutes, null)
        : applyOverride(series, occurrenceDate, start, exception);
    if (overlaps(occ, range)) result.set(key, occ);
  }

  for (const exception of exceptions) {
    if (exception.cancelled || exception.dtstart === null || result.has(exception.occurrenceDate)) continue;
    const occurrenceDate = parseDate(exception.occurrenceDate);
    const occ = applyOverride(series, occurrenceDate, startOf(series), exception);
    if (overlaps(occ, range) && occursOn(series, occurrenceDate)) result.set(exception.occurrenceDate, occ);
  }

  return [...result.values()].sort((a, b) => Temporal.ZonedDateTime.compare(a.start, b.start));
}

function applyOverride(
  series: Series,
  occurrenceDate: Temporal.PlainDate,
  originalStart: Temporal.ZonedDateTime,
  exception: SeriesException,
): Occurrence {
  const start =
    exception.dtstart === null
      ? originalStart
      : parseLocalDateTime(exception.dtstart).toZonedDateTime(seriesZone(series));
  return buildOccurrence(series, occurrenceDate, start, exception.durationMinutes ?? series.durationMinutes, exception);
}

/** Every occurrence date of a finite series (COUNT/UNTIL). null when open ended. */
function finiteStarts(series: Series): Temporal.ZonedDateTime[] | null {
  const rule = ruleFor(series);
  if (rule === null) return [startOf(series)];
  const { count, until } = rule.options();
  if (count === undefined && until === undefined) return null;
  return rule.all().map(inZone(series));
}

/**
 * Last local date touched by the series, for `items.series_end` (the DB
 * derives it itself except for COUNT rules, which need expansion).
 */
export function seriesEnd(series: Series): Temporal.PlainDate | null {
  const starts = finiteStarts(series);
  if (starts === null) return null;
  const last = starts.at(-1);
  if (last === undefined) return startOf(series).toPlainDate();
  return buildOccurrence(series, last.toPlainDate(), last, series.durationMinutes, null).lastDay;
}

/**
 * RRULE for the new series when splitting "this and following" at `from`:
 * a COUNT rule keeps only the occurrences that were still ahead.
 * Returns null when nothing is left.
 */
export function rruleFrom(series: Series, from: Temporal.PlainDate): string | null {
  if (series.rrule === null) return null;
  const countMatch = /(?:^|;)COUNT=(\d+)/.exec(series.rrule);
  if (countMatch?.[1] === undefined) return series.rrule;
  const starts = finiteStarts(series) ?? [];
  const before = starts.filter((s) => Temporal.PlainDate.compare(s.toPlainDate(), from) < 0).length;
  const remaining = Number(countMatch[1]) - before;
  if (remaining <= 0) return null;
  return series.rrule.replace(/COUNT=\d+/, `COUNT=${String(remaining)}`);
}
