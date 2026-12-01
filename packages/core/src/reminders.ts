import { Temporal } from "./dates";
import { expandSeries, type Series, type SeriesException } from "./recurrence";

/** All-day items remind relative to this local time on their day. */
export const ALL_DAY_REMINDER_TIME = "09:00";
const WINDOWS = [7, 62, 400];

export interface ReminderFire {
  occurrenceDate: string;
  /** When the occurrence starts (all-day: 09:00 in the user's zone). */
  start: Temporal.ZonedDateTime;
  fireAt: Temporal.Instant;
}

export interface NextFireInput {
  series: Series;
  exceptions?: readonly SeriesException[];
  offsetMinutes: number;
  /** Only fires strictly after this instant count. */
  after: Temporal.Instant;
  /** The user's zone: all-day reminders and quiet hours use it. */
  timeZone: string;
}

/**
 * Next reminder of a series after `after`. Times are computed in each
 * occurrence's own zone, so a 09:00 event keeps reminding at 08:00 local
 * across DST changes (the UTC instant moves, the wall time doesn't).
 */
export function nextFire({ series, exceptions = [], offsetMinutes, after, timeZone }: NextFireInput): ReminderFire | null {
  const from = after.toZonedDateTimeISO(timeZone).toPlainDate().subtract({ days: 1 });
  for (const days of WINDOWS) {
    const occurrences = expandSeries(series, { from, to: from.add({ days }), timeZone }, exceptions);
    for (const occ of occurrences) {
      const start = occ.allDay
        ? occ.firstDay.toZonedDateTime({ timeZone, plainTime: Temporal.PlainTime.from(ALL_DAY_REMINDER_TIME) })
        : occ.start;
      const fireAt = start.subtract({ minutes: offsetMinutes }).toInstant();
      if (Temporal.Instant.compare(fireAt, after) > 0) {
        return { occurrenceDate: occ.occurrenceDate.toString(), start, fireAt };
      }
    }
  }
  return null;
}

const toTime = (hhmm: string) => Temporal.PlainTime.from(hhmm.length === 5 ? `${hhmm}:00` : hhmm);

/**
 * Pushes an instant out of the user's quiet hours to the moment they end.
 * Windows may cross midnight (22:00–08:00); equal bounds mean no quiet hours.
 */
export function outsideQuietHours(
  instant: Temporal.Instant,
  timeZone: string,
  quietStart: string,
  quietEnd: string,
): Temporal.Instant {
  const start = toTime(quietStart);
  const end = toTime(quietEnd);
  if (Temporal.PlainTime.compare(start, end) === 0) return instant;
  const local = instant.toZonedDateTimeISO(timeZone);
  const time = local.toPlainTime();
  const afterStart = Temporal.PlainTime.compare(time, start) >= 0;
  const beforeEnd = Temporal.PlainTime.compare(time, end) < 0;
  const crossesMidnight = Temporal.PlainTime.compare(start, end) > 0;
  const quiet = crossesMidnight ? afterStart || beforeEnd : afterStart && beforeEnd;
  if (!quiet) return instant;
  // Ends today when we're before the end time, otherwise tomorrow.
  const endDay = beforeEnd ? local.toPlainDate() : local.toPlainDate().add({ days: 1 });
  return endDay.toZonedDateTime({ timeZone, plainTime: end }).toInstant();
}

/** Local wall time of a series start, for messages ("10:30"). */
export function localTime(start: Temporal.ZonedDateTime): string {
  return start.toPlainTime().toString().slice(0, 5);
}
