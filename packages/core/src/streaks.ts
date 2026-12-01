import { Temporal } from "./dates";

export type TargetOp = "gte" | "lte";

/** Whether a measured value meets the daily target (no target = any value counts). */
export function meetsTarget(value: number | null, target: number | null, op: TargetOp): boolean {
  if (value === null) return false;
  if (target === null) return true;
  return op === "gte" ? value >= target : value <= target;
}

export interface StreakInput {
  /** Expected occurrence dates (any order, duplicates ignored). */
  expected: readonly Temporal.PlainDate[];
  /** Dates that count as done. */
  done: ReadonlySet<string>;
  /** Today in the user's zone: a pending occurrence today never breaks a streak. */
  today: Temporal.PlainDate;
}

export interface StreakStats {
  current: number;
  best: number;
  /** done / due, where due excludes the future and a still-pending today. */
  completion: number;
  due: number;
  completed: number;
}

/**
 * Streaks count consecutive *expected* occurrences, so a Mon/Wed/Fri habit
 * done every Mon/Wed/Fri has an unbroken streak across the gaps.
 */
export function streakStats({ expected, done, today }: StreakInput): StreakStats {
  const dates = [...new Set(expected.map(String))]
    .map((d) => Temporal.PlainDate.from(d))
    .filter((d) => Temporal.PlainDate.compare(d, today) <= 0)
    .sort((a, b) => Temporal.PlainDate.compare(a, b));

  const last = dates.at(-1);
  const todayPending = last !== undefined && last.equals(today) && !done.has(today.toString());
  const due = todayPending ? dates.slice(0, -1) : dates;

  let best = 0;
  let run = 0;
  let completed = 0;
  for (const d of due) {
    if (done.has(d.toString())) {
      run += 1;
      completed += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }

  return {
    current: run,
    best,
    completion: due.length === 0 ? 0 : completed / due.length,
    due: due.length,
    completed,
  };
}
