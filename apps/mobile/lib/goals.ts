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
  const days = from ? await loadRange(profile, from, today) : [];
  return summarizeGoals({ goals, days, today });
}
