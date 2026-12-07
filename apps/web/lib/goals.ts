import "server-only";
import { summarizeGoals, summaryFrom, todayIn, type GoalSummary as CoreSummary } from "@gp/core";
import type { GoalRow } from "@gp/db";
import { getAgenda } from "@/lib/agenda";
import { createClient } from "@/lib/supabase/server";

export type GoalSummary = CoreSummary<GoalRow>;

/** Goals with progress (the calculation lives in @gp/core, shared with the app). */
export async function goalSummaries(userId: string, timeZone: string, onlyId?: string): Promise<GoalSummary[]> {
  const supabase = await createClient();
  let query = supabase.from("goals").select("*").is("deleted_at", null).order("end_date");
  if (onlyId) query = query.eq("id", onlyId);
  const { data: goals, error } = await query.limit(200);
  if (error) throw new Error(error.message);
  if (!goals || goals.length === 0) return [];

  const today = todayIn(timeZone);
  const from = summaryFrom(goals, today);
  const days = from ? await getAgenda(userId, from, today, timeZone) : [];

  return summarizeGoals({ goals, days, today });
}
