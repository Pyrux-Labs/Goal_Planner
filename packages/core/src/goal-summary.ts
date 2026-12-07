import type { AgendaDay } from "./agenda";
import { parseDate, type Temporal } from "./dates";
import { metricProgress, type GoalProgress } from "./goal-progress";
import { periodStats } from "./stats";
import { toOccurrences } from "./stat-occurrences";

/** The goal columns the summary needs (a `goals` row satisfies it). */
export interface SummaryGoal {
  id: string;
  start_date: string;
  end_date: string;
  metric_item_id: string | null;
  target_value: number | null;
  direction: string | null;
}

export interface GoalSummary<G extends SummaryGoal = SummaryGoal> {
  goal: G;
  progress: GoalProgress;
  unit: string | null;
  daysLeft: number;
  ended: boolean;
}

export interface GoalSummaryInput<G extends SummaryGoal> {
  goals: readonly G[];
  /** Agenda from `summaryFrom(goals, today)` to today (only needed for goals without a metric). */
  days: readonly AgendaDay[];
  /** Logged values of the metric habits, oldest first. */
  values: readonly { item_id: string; occurrence_date: string; value: number | null }[];
  units: readonly { id: string; unit: string | null }[];
  today: Temporal.PlainDate;
}

/** First day the agenda has to cover: the earliest start of a goal without a metric, at most a year back. */
export function summaryFrom(goals: readonly SummaryGoal[], today: Temporal.PlainDate): Temporal.PlainDate | null {
  const starts = goals.filter((g) => !g.metric_item_id).map((g) => g.start_date);
  if (starts.length === 0) return null;
  const yearAgo = today.subtract({ days: 365 }).toString();
  const earliest = starts.reduce((a, b) => (a < b ? a : b));
  const from = earliest > yearAgo ? earliest : yearAgo;
  return from <= today.toString() ? parseDate(from) : null;
}

/** Goals with progress: metric goals from their habit's values, the rest from done occurrences so far. */
export function summarizeGoals<G extends SummaryGoal>({ goals, days, values, units, today }: GoalSummaryInput<G>): GoalSummary<G>[] {
  return goals.map((goal) => {
    const left = today.until(goal.end_date, { largestUnit: "days" }).days;
    const daysLeft = Math.max(0, left);
    const ended = left < 0;
    if (goal.metric_item_id && goal.target_value !== null) {
      const series = values.filter((v) => v.item_id === goal.metric_item_id && v.occurrence_date >= goal.start_date && v.value !== null);
      const start = series[0]?.value ?? null;
      const current = series.at(-1)?.value ?? null;
      return {
        goal,
        unit: units.find((m) => m.id === goal.metric_item_id)?.unit ?? null,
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
