import { parseDate, startOfWeek, type AgendaItem, type Temporal } from "@gp/core";

/** Quarter-hour rows in the week grid (24 h × 4). */
export const SLOTS = 96;
const MAX_LANES = 4;

/** The weeks (4 to 6) covering the month of `anchor`, neighbour days included. */
export function monthWeeks(anchor: Temporal.PlainDate, weekStart: number): Temporal.PlainDate[][] {
  const first = startOfWeek(anchor.with({ day: 1 }), weekStart);
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => first.add({ days: w * 7 + d })));
  return weeks.filter((week) => week.some((day) => day.month === anchor.month));
}

export interface PlacedItem {
  item: AgendaItem;
  /** 1-based grid row (quarter hours from 00:00). */
  row: number;
  span: number;
  /** 0-based lane among overlapping items, and how many lanes that cluster uses. */
  lane: number;
  lanes: number;
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * Places timed items of one day on the quarter-hour grid. Overlapping items
 * share the column in lanes (greedy, like most calendars); after MAX_LANES
 * they stack in the last lane.
 */
export function layoutDay(items: readonly AgendaItem[]): PlacedItem[] {
  const timed = items
    .filter((i) => i.time !== null)
    .map((item) => {
      const start = minutesOf(item.time ?? "00:00");
      const row = Math.floor(start / 15) + 1;
      const span = Math.max(2, Math.min(SLOTS + 1 - row, Math.ceil(Math.max(item.durationMinutes, 30) / 15)));
      return { item, row, span };
    })
    .sort((a, b) => a.row - b.row || b.span - a.span);

  const placed: PlacedItem[] = [];
  let cluster: PlacedItem[] = [];
  let clusterEnd = 0;
  const laneEnds: number[] = [];

  const flush = () => {
    const lanes = Math.min(MAX_LANES, Math.max(1, ...cluster.map((p) => p.lane + 1)));
    for (const p of cluster) placed.push({ ...p, lanes });
    cluster = [];
    laneEnds.length = 0;
  };

  for (const t of timed) {
    if (cluster.length > 0 && t.row >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= t.row);
    if (lane === -1) lane = laneEnds.length;
    lane = Math.min(lane, MAX_LANES - 1);
    laneEnds[lane] = t.row + t.span;
    cluster.push({ ...t, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, t.row + t.span);
  }
  if (cluster.length > 0) flush();
  return placed;
}

/** "YYYY-MM-DD" days of the week containing `date`. */
export function weekDays(date: string, weekStart: number): string[] {
  const first = startOfWeek(parseDate(date), weekStart);
  return Array.from({ length: 7 }, (_, i) => first.add({ days: i }).toString());
}
