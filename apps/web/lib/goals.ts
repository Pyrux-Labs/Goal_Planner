import "server-only";
import { parseDate, periodStats, todayIn } from "@gp/core";
import type { GoalRow } from "@gp/db";
import { getAgenda } from "@/lib/agenda";
import { metricProgress, type GoalProgress } from "@/lib/goal-progress";
import { toOccurrences } from "@/lib/stat-occurrences";
import { createClient } from "@/lib/supabase/server";

export interface GoalSummary {
  goal: GoalRow;
  progress: GoalProgress;
  unit: string | null;
  daysLeft: number;
  ended: boolean;
}

const minDate = (a: string, b: string) => (a < b ? a : b);

/** Goals with progress: metric goals from their habit's values, the rest from done occurrences so far. */
export async function goalSummaries(userId: string, timeZone: string, onlyId?: string): Promise<GoalSummary[]> {
  const supabase = await createClient();
  let query = supabase.from("goals").select("*").is("deleted_at", null).order("end_date");
  if (onlyId) query = query.eq("id", onlyId);
  const { data: goals, error } = await query.limit(200);
  if (error) throw new Error(error.message);
  if (!goals || goals.length === 0) return [];

  const today = todayIn(timeZone);
  const completionGoals = goals.filter((g) => !g.metric_item_id);
  let days: Awaited<ReturnType<typeof getAgenda>> = [];
  if (completionGoals.length > 0) {
    // At most a year back keeps the expansion cheap; older days count as before.
    const yearAgo = today.subtract({ days: 365 }).toString();
    const earliest = completionGoals.map((g) => g.start_date).reduce(minDate);
    const from = earliest > yearAgo ? earliest : yearAgo;
    if (from <= today.toString()) days = await getAgenda(userId, parseDate(from), today, timeZone);
  }

  const metricIds = goals.map((g) => g.metric_item_id).filter((x): x is string => x !== null);
  const [{ data: metricItems }, { data: values }] = await Promise.all([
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

  return goals.map((goal) => {
    const left = today.until(goal.end_date, { largestUnit: "days" }).days;
    const daysLeft = Math.max(0, left);
    const ended = left < 0;
    if (goal.metric_item_id && goal.target_value !== null) {
      const series = (values ?? []).filter(
        (v) => v.item_id === goal.metric_item_id && v.occurrence_date >= goal.start_date && v.value !== null,
      );
      const start = series[0]?.value ?? null;
      const current = series.at(-1)?.value ?? null;
      return {
        goal,
        unit: metricItems?.find((m) => m.id === goal.metric_item_id)?.unit ?? null,
        daysLeft,
        ended,
        progress: {
          kind: "metric",
          ratio: metricProgress({
            start,
            current,
            target: goal.target_value,
            direction: goal.direction === "increase" ? "increase" : "decrease",
          }),
          current,
          done: series.length,
          expected: 0,
        },
      };
    }
    // Same calculation as the stats page: only what was due so far counts.
    const stats = periodStats({
      occurrences: toOccurrences(days, (id) => id === goal.id),
      from: parseDate(goal.start_date),
      to: parseDate(goal.end_date),
      today,
    });
    const done = stats.completed;
    const expected = stats.due;
    return {
      goal,
      unit: null,
      daysLeft,
      ended,
      progress: { kind: expected === 0 ? "empty" : "completion", ratio: expected === 0 ? 0 : done / expected, current: null, done, expected },
    };
  });
}
