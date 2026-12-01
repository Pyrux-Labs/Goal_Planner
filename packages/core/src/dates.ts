import { Temporal } from "temporal-polyfill";

export { Temporal };

/**
 * "Today" as a calendar date in the user's zone. Never derive it from
 * `toISOString()` (that is UTC: in Argentina it says tomorrow after 21:00).
 */
export function todayIn(timeZone: string, now: Temporal.Instant = Temporal.Now.instant()): Temporal.PlainDate {
  return now.toZonedDateTimeISO(timeZone).toPlainDate();
}

/**
 * Parses "YYYY-MM-DD" as a calendar date. `new Date("YYYY-MM-DD")` is UTC
 * midnight and shows the previous day west of Greenwich.
 */
export function parseDate(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value, { overflow: "reject" });
}

/** Parses a local wall-clock "YYYY-MM-DDTHH:mm[:ss]" (Postgres `timestamp`). */
export function parseLocalDateTime(value: string): Temporal.PlainDateTime {
  return Temporal.PlainDateTime.from(value.replace(" ", "T"), { overflow: "reject" });
}

/** Inclusive list of dates from `from` to `to`. */
export function eachDay(from: Temporal.PlainDate, to: Temporal.PlainDate): Temporal.PlainDate[] {
  const days: Temporal.PlainDate[] = [];
  for (let d = from; Temporal.PlainDate.compare(d, to) <= 0; d = d.add({ days: 1 })) {
    days.push(d);
  }
  return days;
}

/** First day of the week containing `date`; weekStart is ISO (1 = Monday … 7 = Sunday). */
export function startOfWeek(date: Temporal.PlainDate, weekStart: number): Temporal.PlainDate {
  const back = (date.dayOfWeek - weekStart + 7) % 7;
  return date.subtract({ days: back });
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    Temporal.Now.instant().toZonedDateTimeISO(timeZone);
    return true;
  } catch {
    return false;
  }
}
