import type { Temporal} from "@gp/core";
import { streakStats } from "@gp/core";

interface GroupMemberStats {
  userId: string;
  current: number;
  best: number;
  completion: number;
  completed: number;
  due: number;
}

export interface GroupStats {
  /** Sorted for the ranking: completion, then current streak, then best. */
  members: GroupMemberStats[];
  /** Consecutive expected occurrences everyone completed (a pending today doesn't break it). */
  groupStreak: number;
}

/** Ranking and group streak inside a shared item. */
export function groupStats({
  expected,
  doneBy,
  today,
}: {
  expected: readonly Temporal.PlainDate[];
  /** userId → dates (YYYY-MM-DD) that count as done. */
  doneBy: ReadonlyMap<string, ReadonlySet<string>>;
  today: Temporal.PlainDate;
}): GroupStats {
  const members = [...doneBy].map(([userId, done]) => ({ userId, ...streakStats({ expected, done, today }) }));
  members.sort((a, b) => b.completion - a.completion || b.current - a.current || b.best - a.best);

  const dates = [...new Set(expected.map(String))]
    .filter((d) => d <= today.toString())
    .sort()
    .reverse();
  const people = [...doneBy.values()];
  const allDone = (d: string) => people.length > 0 && people.every((done) => done.has(d));
  let groupStreak = 0;
  for (const [i, d] of dates.entries()) {
    if (allDone(d)) groupStreak += 1;
    else if (i === 0 && d === today.toString()) continue;
    else break;
  }
  return { members, groupStreak };
}
