import type { Series, SeriesException } from "@gp/core";
import type { Json } from "@gp/db";

/** Row shape of `reminders_to_schedule` (the jsonb columns are built in SQL). */
export interface ScheduleRow {
  reminder_id: string;
  offset_minutes: number;
  item: Json;
  exceptions: Json;
}

const isRecord = (v: Json): v is Record<string, Json> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: Json | undefined) => (typeof v === "string" ? v : null);

/** Postgres timestamps come as "YYYY-MM-DDTHH:mm:ss"; core wants "YYYY-MM-DDTHH:mm[:ss]". */
const local = (v: Json | undefined) => str(v)?.slice(0, 19) ?? null;

export function reminderFromRow(row: ScheduleRow): { series: Series; exceptions: SeriesException[]; offsetMinutes: number } | null {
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
