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
