import { occursOn, parseDate, parseLocalDateTime } from "@gp/core";
import ical, { ICalCalendarMethod } from "ical-generator";

export interface IcsItem {
  id: string;
  title: string;
  notes: string | null;
  location: string | null;
  all_day: boolean;
  dtstart: string;
  tzid: string;
  duration_minutes: number;
  rrule: string | null;
}

/** One day of a series: cancelled, or with its own values (null = the series' one). */
export interface IcsException {
  item_id: string;
  occurrence_date: string;
  cancelled: boolean;
  dtstart: string | null;
  duration_minutes: number | null;
  title: string | null;
  notes: string | null;
  location: string | null;
}

const compact = (d: { toString(): string }) => d.toString().replaceAll("-", "");
const compactTime = (t: { toString(): string }) => t.toString().slice(0, 8).replaceAll(":", "").padEnd(6, "0");

/** RRULE (+ EXDATE) inserted verbatim: ical-generator ignores `exclude` with a raw rule. */
function rule(rrule: string, exdate: string | null): string {
  return exdate ? `RRULE:${rrule}\r\n${exdate}` : `RRULE:${rrule}`;
}

/** What an event says: the item, or one of its days (`day`, at the series' time) with its own changes. */
function details(item: IcsItem, day = parseLocalDateTime(item.dtstart), change?: IcsException) {
  const local = change?.dtstart ? parseLocalDateTime(change.dtstart) : day;
  const minutes = change?.duration_minutes ?? item.duration_minutes;
  const text = {
    id: item.id,
    summary: change?.title ?? item.title,
    description: change?.notes ?? item.notes,
    location: change?.location ?? item.location,
  };
  if (item.all_day) {
    const start = local.toPlainDate();
    const days = Math.max(1, Math.ceil(minutes / 1440));
    return { ...text, allDay: true, start: start.toString(), end: start.add({ days }).toString() };
  }
  // Temporal values, not Date: a Date is formatted in the machine's zone
  // under the item's TZID (3 h off on a UTC server for Argentina).
  const start = local.toZonedDateTime(item.tzid);
  return { ...text, start, end: start.add({ minutes }), timezone: item.tzid };
}

/**
 * Builds an .ics with one VEVENT per series: the RRULE is exported as is and
 * cancelled occurrences become EXDATEs, so Google/Apple/Outlook expand it
 * the same way @gp/core does. A day changed on its own is another VEVENT with
 * the same UID, whose RECURRENCE-ID says which day it replaces.
 */
export function buildIcs(items: readonly IcsItem[], exceptions: readonly IcsException[], name = "Goal Planner"): string {
  const cal = ical({ name, prodId: { company: "Pyrux", product: "Goal Planner", language: "ES" } });
  cal.method(ICalCalendarMethod.PUBLISH);

  for (const item of items) {
    const first = parseLocalDateTime(item.dtstart);
    const changes = exceptions.filter((e) => e.item_id === item.id);

    if (!item.rrule) {
      const change = changes.find((e) => e.occurrence_date === first.toPlainDate().toString());
      if (!change?.cancelled) cal.createEvent(details(item, first, change));
      continue;
    }

    const cancelled = changes.filter((e) => e.cancelled).map((e) => parseDate(e.occurrence_date));
    const exdate = item.all_day
      ? `EXDATE;VALUE=DATE:${cancelled.map(compact).join(",")}`
      : `EXDATE;TZID=${item.tzid}:${cancelled.map((d) => `${compact(d)}T${compactTime(first.toPlainTime())}`).join(",")}`;
    cal.createEvent({ ...details(item), repeating: rule(item.rrule, cancelled.length ? exdate : null) });

    const series = {
      id: item.id,
      allDay: item.all_day,
      dtstart: item.dtstart,
      tzid: item.tzid,
      durationMinutes: item.duration_minutes,
      rrule: item.rrule,
    };
    for (const change of changes) {
      const date = parseDate(change.occurrence_date);
      // A change outlives its day when the rule changes: the app ignores it too.
      if (change.cancelled || !occursOn(series, date)) continue;
      const day = date.toPlainDateTime(first.toPlainTime());
      cal.createEvent({
        ...details(item, day, change),
        recurrenceId: item.all_day ? date.toString() : day.toZonedDateTime(item.tzid),
      });
    }
  }

  return cal.toString();
}
