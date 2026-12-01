import type { AgendaDay } from "@/lib/agenda-build";

export interface GoalProgress {
  /** 0..1 */
  ratio: number;
  kind: "metric" | "completion" | "empty";
  current: number | null;
  done: number;
  expected: number;
}

export interface MetricInput {
  start: number | null;
  current: number | null;
  target: number;
  direction: "increase" | "decrease";
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Distance covered from the first logged value to the target. */
export function metricProgress({ start, current, target, direction }: MetricInput): number {
  if (start === null || current === null) return 0;
  if (direction === "decrease" ? current <= target : current >= target) return 1;
  const span = start - target;
  if (span === 0) return 0;
  return clamp((start - current) / span);
}

/** Share of done occurrences (tasks and habits linked to the goal) so far. */
export function completionProgress(days: readonly AgendaDay[], goalId: string): { done: number; expected: number } {
  let done = 0;
  let expected = 0;
  const seen = new Set<string>();
  for (const day of days) {
    for (const item of [...day.habits, ...day.agenda]) {
      if (item.goal?.id !== goalId || item.kind === "event" || seen.has(item.key)) continue;
      seen.add(item.key);
      expected += 1;
      if (item.done) done += 1;
    }
  }
  return { done, expected };
}
