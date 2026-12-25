import { type Series, type SeriesException, type Temporal, nextFire, outsideQuietHours } from "@gp/core";
import type { Database, Json } from "@gp/db";

type ReminderJob = Database["public"]["Tables"]["reminder_jobs"]["Insert"];

/** Row shape of `reminders_to_schedule` (the jsonb columns are built in SQL). */
export interface ScheduleRow {
  reminder_id: string;
  user_id: string;
  timezone: string;
  quiet_start: string;
  quiet_end: string;
  offset_minutes: number;
  item: Json;
  exceptions: Json;
}

const isRecord = (v: Json): v is Record<string, Json> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: Json | undefined) => (typeof v === "string" ? v : null);

/** Postgres timestamps come as "YYYY-MM-DDTHH:mm:ss"; core wants "YYYY-MM-DDTHH:mm[:ss]". */
const local = (v: Json | undefined) => str(v)?.slice(0, 19) ?? null;

export function reminderFromRow(row: Pick<ScheduleRow, "offset_minutes" | "item" | "exceptions">): { series: Series; exceptions: SeriesException[]; offsetMinutes: number } | null {
  const item = row.item;
  if (!isRecord(item)) return null;
  const id = str(item.id);
  const dtstart = local(item.dtstart);
  const tzid = str(item.tzid);
  if (!id || !dtstart || !tzid) return null;
  const exceptions = Array.isArray(row.exceptions) ? row.exceptions.filter(isRecord) : [];
  return {
    offsetMinutes: row.offset_minutes,
    series: {
      id,
      allDay: item.all_day === true,
      dtstart,
      tzid,
      durationMinutes: typeof item.duration_minutes === "number" ? item.duration_minutes : 0,
      rrule: str(item.rrule),
    },
    exceptions: exceptions.flatMap((e) => {
      const occurrenceDate = str(e.occurrence_date);
      if (!occurrenceDate) return [];
      return [
        {
          occurrenceDate,
          cancelled: e.cancelled === true,
          dtstart: local(e.dtstart),
          durationMinutes: typeof e.duration_minutes === "number" ? e.duration_minutes : null,
          title: null,
          notes: null,
          location: null,
        },
      ];
    }),
  };
}

/** The next time a reminder fires, or null when nothing is ahead. */
export function nextJob(row: ScheduleRow, now: Temporal.Instant): ReminderJob | null {
  const input = reminderFromRow(row);
  const fire = input && nextFire({ ...input, after: now, timeZone: row.timezone });
  if (!fire) return null;
  return {
    reminder_id: row.reminder_id,
    user_id: row.user_id,
    occurrence_date: fire.occurrenceDate,
    fire_at: outsideQuietHours(fire.fireAt, row.timezone, row.quiet_start, row.quiet_end).toString(),
  };
}

/**
 * Keeps a reminder with nothing to send out of the next runs, which only take
 * the ones without a job: enough of them would leave no room for new ones.
 * It gets another look when its item changes, and every night.
 */
export function parkedJob(row: ScheduleRow, now: Temporal.Instant): ReminderJob {
  return {
    reminder_id: row.reminder_id,
    user_id: row.user_id,
    occurrence_date: now.toZonedDateTimeISO("UTC").toPlainDate().toString(),
    fire_at: "infinity",
  };
}
