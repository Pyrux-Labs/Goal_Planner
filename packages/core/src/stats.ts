import { Temporal } from "./dates";
import { streakStats, type StreakStats } from "./streaks";

/**
 * The one place where completion numbers are computed (stats page, goals,
 * API), so every screen shows the same figures.
 */

export interface StatOccurrence {
  itemId: string;
  title: string;
  kind: "task" | "habit" | "event";
  /** Local date the occurrence belongs to. */
  date: string;
  done: boolean;
  value: number | null;
}

export interface Rate {
  due: number;
  completed: number;
  /** 0..1 (0 when nothing was due). */
  completion: number;
}

export interface ItemStats extends Rate {
  itemId: string;
  title: string;
  kind: StatOccurrence["kind"];
  streak: StreakStats;
  /** Logged values in the period, oldest first. */
  values: { date: string; value: number }[];
}

export interface PeriodStats extends Rate {
  /** ISO weekday 1 (Mon) … 7 (Sun). */
  byWeekday: (Rate & { weekday: number })[];
  bestWeekday: number | null;
  daily: (Rate & { date: string })[];
  items: ItemStats[];
}

export interface PeriodInput {
  /** Occurrences from `historyFrom` (for streaks) up to `to`. */
  occurrences: readonly StatOccurrence[];
  from: Temporal.PlainDate;
  to: Temporal.PlainDate;
  today: Temporal.PlainDate;
}

const rate = (due: number, completed: number): Rate => ({ due, completed, completion: due === 0 ? 0 : completed / due });

/** Due = past, or today and already done (a pending today never counts against you). */
function isDue(o: StatOccurrence, today: string): boolean {
  return o.date < today || (o.date === today && o.done);
}

export function periodStats({ occurrences, from, to, today }: PeriodInput): PeriodStats {
  const t = today.toString();
  const f = from.toString();
  const e = to.toString();
  const countable = occurrences.filter((o) => o.kind !== "event");
  const inPeriod = countable.filter((o) => o.date >= f && o.date <= e);
  const due = inPeriod.filter((o) => isDue(o, t));

  const weekdays = Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, due: 0, completed: 0 }));
  const days = new Map<string, { due: number; completed: number }>();
  for (const o of due) {
    const w = weekdays[Temporal.PlainDate.from(o.date).dayOfWeek - 1];
    if (w) {
      w.due += 1;
      if (o.done) w.completed += 1;
    }
    const d = days.get(o.date) ?? { due: 0, completed: 0 };
    d.due += 1;
    if (o.done) d.completed += 1;
    days.set(o.date, d);
  }
  const byWeekday = weekdays.map((w) => ({ weekday: w.weekday, ...rate(w.due, w.completed) }));
  const ranked = byWeekday.filter((w) => w.due > 0).sort((a, b) => b.completion - a.completion || b.due - a.due);

  const daily: PeriodStats["daily"] = [];
  for (let d = from; Temporal.PlainDate.compare(d, to) <= 0; d = d.add({ days: 1 })) {
    const x = days.get(d.toString()) ?? { due: 0, completed: 0 };
    daily.push({ date: d.toString(), ...rate(x.due, x.completed) });
  }

  const byItem = new Map<string, StatOccurrence[]>();
  for (const o of countable) {
    const list = byItem.get(o.itemId) ?? [];
    list.push(o);
    byItem.set(o.itemId, list);
  }
  const items: ItemStats[] = [];
  for (const [itemId, list] of byItem) {
    const period = list.filter((o) => o.date >= f && o.date <= e);
    if (period.length === 0) continue;
    const first = list[0];
    if (!first) continue;
    const periodDue = period.filter((o) => isDue(o, t));
    items.push({
      itemId,
      title: first.title,
      kind: first.kind,
      ...rate(periodDue.length, periodDue.filter((o) => o.done).length),
      streak: streakStats({
        expected: list.map((o) => Temporal.PlainDate.from(o.date)),
        done: new Set(list.filter((o) => o.done).map((o) => o.date)),
        today: Temporal.PlainDate.compare(to, today) < 0 ? to : today,
      }),
      values: period
        .filter((o): o is StatOccurrence & { value: number } => o.value !== null)
        .map((o) => ({ date: o.date, value: o.value }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    });
  }
  items.sort((a, b) => b.completion - a.completion || b.due - a.due || a.title.localeCompare(b.title));

  return {
    ...rate(due.length, due.filter((o) => o.done).length),
    byWeekday,
    bestWeekday: ranked[0]?.weekday ?? null,
    daily,
    items,
  };
}
