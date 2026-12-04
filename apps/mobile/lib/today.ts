import { expandSeries, todayIn } from "@gp/core";
import { supabase } from "./supabase";

export interface TodayRow {
  key: string;
  title: string;
  time: string | null;
  kind: string;
}

/** Today's occurrences in the profile's zone, expanded with @gp/core like the web agenda. */
export async function loadToday(): Promise<{ date: string; rows: TodayRow[] }> {
  const { data: profile, error: profileError } = await supabase.from("profiles").select("timezone").single();
  if (profileError) throw profileError;
  const timeZone = profile.timezone;
  const today = todayIn(timeZone);
  const { data: items, error } = await supabase.rpc("items_in_range", {
    p_from: today.subtract({ days: 1 }).toString(),
    p_to: today.add({ days: 1 }).toString(),
  });
  if (error) throw error;

  const rows: { row: TodayRow; sort: number }[] = [];
  for (const item of items) {
    const occurrences = expandSeries(
      {
        id: item.id,
        allDay: item.all_day,
        dtstart: item.dtstart,
        tzid: item.tzid,
        durationMinutes: item.duration_minutes,
        rrule: item.rrule,
      },
      { from: today, to: today, timeZone },
    );
    for (const occurrence of occurrences) {
      const local = occurrence.start.withTimeZone(timeZone);
      rows.push({
        sort: occurrence.allDay ? -1 : local.epochMilliseconds,
        row: {
          key: `${item.id}:${occurrence.occurrenceDate.toString()}`,
          title: occurrence.override?.title ?? item.title,
          time: occurrence.allDay ? null : local.toPlainTime().toString({ smallestUnit: "minute" }),
          kind: item.kind,
        },
      });
    }
  }
  rows.sort((a, b) => a.sort - b.sort);
  return { date: today.toLocaleString("es-AR", { weekday: "long", day: "numeric", month: "long" }), rows: rows.map((r) => r.row) };
}
