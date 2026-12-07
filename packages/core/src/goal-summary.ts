import type { AgendaDay } from "./agenda";
import { parseDate, type Temporal } from "./dates";
import type { GoalProgress } from "./goal-progress";
import { periodStats } from "./stats";
import { toOccurrences } from "./stat-occurrences";

/** The goal columns the summary needs (a `goals` row satisfies it). */
export interface SummaryGoal {
  id: string;
  start_date: string;
  end_date: string;
}

export interface GoalSummary<G extends SummaryGoal = SummaryGoal> {
  goal: G;
  progress: GoalProgress;
  daysLeft: number;
  ended: boolean;
}

export interface GoalSummaryInput<G extends SummaryGoal> {
  goals: readonly G[];
  /** Agenda from `summaryFrom(goals, today)` to today. */
  days: readonly AgendaDay[];
  today: Temporal.PlainDate;
}

/** First day the agenda has to cover: the earliest goal start, at most a year back. */
export function summaryFrom(goals: readonly SummaryGoal[], today: Temporal.PlainDate): Temporal.PlainDate | null {
  const starts = goals.map((g) => g.start_date);
  if (starts.length === 0) return null;
  const yearAgo = today.subtract({ days: 365 }).toString();
  const earliest = starts.reduce((a, b) => (a < b ? a : b));
  const from = earliest > yearAgo ? earliest : yearAgo;
  return from <= today.toString() ? parseDate(from) : null;
}

/** Goals with progress: done occurrences of their items over what was due so far. */
export function summarizeGoals<G extends SummaryGoal>({ goals, days, today }: GoalSummaryInput<G>): GoalSummary<G>[] {
  return goals.map((goal) => {
    const left = today.until(goal.end_date, { largestUnit: "days" }).days;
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
      daysLeft: Math.max(0, left),
      ended: left < 0,
      progress: { kind: expected === 0 ? "empty" : "completion", ratio: expected === 0 ? 0 : done / expected, done, expected },
    };
  });
}
