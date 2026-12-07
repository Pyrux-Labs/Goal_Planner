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
  const metricIds = goals.map((g) => g.metric_item_id).filter((x): x is string => x !== null);
  const [days, { data: units }, { data: values }] = await Promise.all([
    from ? getAgenda(userId, from, today, timeZone) : Promise.resolve([]),
    metricIds.length
      ? supabase.from("items").select("id, unit").in("id", metricIds)
      : Promise.resolve({ data: [] as { id: string; unit: string | null }[] }),
    metricIds.length
      ? supabase
          .from("entries")
          .select("item_id, occurrence_date, value")
          .eq("user_id", userId)
          .in("item_id", metricIds)
          .not("value", "is", null)
          .order("occurrence_date")
          .limit(1000)
      : Promise.resolve({ data: [] as { item_id: string; occurrence_date: string; value: number | null }[] }),
  ]);

  return summarizeGoals({ goals, days, values: values ?? [], units: units ?? [], today });
}
