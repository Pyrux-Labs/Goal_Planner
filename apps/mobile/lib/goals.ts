import { summarizeGoals, summaryFrom, todayIn, type GoalSummary } from "@gp/core";
import type { GoalRow } from "@gp/db";
import { loadRange, type Profile } from "./agenda";
import { supabase } from "./supabase";

export type MobileGoalSummary = GoalSummary<GoalRow>;

/** Same data and calculation as the web's goals page (summarizeGoals in @gp/core). */
export async function loadGoals(profile: Profile): Promise<MobileGoalSummary[]> {
  const { data: goals, error } = await supabase.from("goals").select("*").is("deleted_at", null).order("end_date").limit(200);
  if (error) throw new Error(error.message);
  if (goals.length === 0) return [];

  const today = todayIn(profile.timeZone);
  const from = summaryFrom(goals, today);
  const metricIds = goals.map((g) => g.metric_item_id).filter((x): x is string => x !== null);
  const [days, units, values] = await Promise.all([
    from ? loadRange(profile, from, today) : Promise.resolve([]),
    metricIds.length ? supabase.from("items").select("id, unit").in("id", metricIds).then((r) => r.data ?? []) : Promise.resolve([]),
    metricIds.length
      ? supabase
          .from("entries")
          .select("item_id, occurrence_date, value")
          .eq("user_id", profile.id)
          .in("item_id", metricIds)
          .not("value", "is", null)
          .order("occurrence_date")
          .limit(1000)
          .then((r) => r.data ?? [])
      : Promise.resolve([]),
  ]);
  return summarizeGoals({ goals, days, values, units, today });
}
