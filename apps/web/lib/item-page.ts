import "server-only";
import { WEEKDAYS, type Weekday } from "@gp/core";
import { getFormatter } from "next-intl/server";
import { must } from "@/lib/supabase/must";
import { createClient } from "@/lib/supabase/server";

/** Data both item pages need: the goal picker and localized weekday initials. */
export async function itemFormContext() {
  const supabase = await createClient();
  const format = await getFormatter();
  const goals = must(
    await supabase.from("goals").select("id, title, color, icon").is("deleted_at", null).order("created_at", { ascending: false }).limit(200),
  );
  // 2024-01-01 was a Monday.
  const weekdayLabels = Object.fromEntries(
    WEEKDAYS.map((d, i) => [d, format.dateTime(new Date(Date.UTC(2024, 0, 1 + i)), { weekday: "short", timeZone: "UTC" })]),
  ) as Record<Weekday, string>;
  return { goals, weekdayLabels };
}

export const pickString = (v: string | string[] | undefined): string | undefined => (typeof v === "string" ? v : undefined);
export const isIsoDate = (v: string | undefined): v is string => v !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(v);
