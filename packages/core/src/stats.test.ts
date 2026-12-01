import { describe, expect, it } from "vitest";
import { parseDate } from "./dates";
import { periodStats, type StatOccurrence } from "./stats";

// December 2026: Gym Mon/Wed/Fri, Peso daily with values, one event (ignored).
const gymDays = ["2026-11-27", "2026-11-30", "2026-12-02", "2026-12-04", "2026-12-07", "2026-12-09", "2026-12-11"];
const gymDone = new Set(["2026-11-27", "2026-11-30", "2026-12-02", "2026-12-04", "2026-12-09"]);
const occurrences: StatOccurrence[] = [
  ...gymDays.map((date) => ({ itemId: "gym", title: "Gym", kind: "habit" as const, date, done: gymDone.has(date), value: null })),
  ...["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"].map((date, i) => ({
    itemId: "peso", title: "Peso", kind: "habit" as const, date, done: i % 2 === 0, value: i % 2 === 0 ? 90 - i : null,
  })),
  { itemId: "dent", title: "Dentista", kind: "event", date: "2026-12-03", done: false, value: null },
];

const stats = periodStats({
  occurrences,
  from: parseDate("2026-12-01"),
  to: parseDate("2026-12-31"),
  today: parseDate("2026-12-10"),
});

describe("periodStats", () => {
  it("counts only due occurrences inside the period, never events", () => {
    // Gym due in Dec before today: 2, 4, 7, 9 (done 2, 4, 9) → 3/4.
    // Peso due: 1..9 (9 days, done 1,3,5,7,9 → 5) and today 10 is pending → excluded.
    expect(stats).toMatchObject({ due: 13, completed: 8 });
    expect(stats.completion).toBeCloseTo(8 / 13);
  });

  it("ranks weekdays and builds a daily series for the whole period", () => {
    expect(stats.daily).toHaveLength(31);
    expect(stats.daily.find((d) => d.date === "2026-12-02")).toMatchObject({ due: 2, completed: 1 });
    const wednesday = stats.byWeekday.find((w) => w.weekday === 3);
    // Wed 2: gym ✓, peso ✗; Wed 9: gym ✓, peso ✓.
    expect(wednesday).toMatchObject({ due: 4, completed: 3 });
    expect(stats.bestWeekday).not.toBeNull();
  });

  it("keeps streaks across the month boundary and lists values", () => {
    const gym = stats.items.find((i) => i.itemId === "gym");
    // 27 Nov ✓, 30 ✓, 2 ✓, 4 ✓, 7 ✗, 9 ✓ → current 1, best 4.
    expect(gym?.streak).toMatchObject({ current: 1, best: 4 });
    const peso = stats.items.find((i) => i.itemId === "peso");
    expect(peso?.values.map((v) => v.value)).toEqual([90, 88, 86, 84, 82]);
    expect(stats.items.map((i) => i.itemId)).not.toContain("dent");
  });
});
