import { describe, expect, it } from "vitest";
import { eachDay, parseDate } from "./dates";
import { meetsTarget, streakStats } from "./streaks";

const d = parseDate;
const set = (...xs: string[]) => new Set(xs);

describe("streakStats", () => {
  const mwf = ["2026-01-05", "2026-01-07", "2026-01-09", "2026-01-12", "2026-01-14"].map(d);

  it("counts expected occurrences only (gaps between Mon/Wed/Fri do not break it)", () => {
    const s = streakStats({ expected: mwf, done: set("2026-01-05", "2026-01-07", "2026-01-09", "2026-01-12"), today: d("2026-01-13") });
    expect(s).toMatchObject({ current: 4, best: 4, due: 4, completed: 4, completion: 1 });
  });

  it("a still-pending today does not break the streak", () => {
    const s = streakStats({ expected: mwf, done: set("2026-01-09", "2026-01-12"), today: d("2026-01-14") });
    expect(s.current).toBe(2);
    expect(s.due).toBe(4);
  });

  it("a missed occurrence resets current but keeps best", () => {
    const s = streakStats({ expected: mwf, done: set("2026-01-05", "2026-01-07", "2026-01-09", "2026-01-14"), today: d("2026-01-14") });
    expect(s).toMatchObject({ current: 1, best: 3, completed: 4, due: 5 });
  });

  it("ignores the future and works across the year change", () => {
    const days = eachDay(d("2026-12-29"), d("2027-01-05"));
    const s = streakStats({ expected: days, done: set(...days.map(String)), today: d("2027-01-02") });
    expect(s).toMatchObject({ current: 5, best: 5, due: 5 });
  });

  it("no due occurrences means 0% instead of NaN", () => {
    expect(streakStats({ expected: [], done: set(), today: d("2026-01-01") }).completion).toBe(0);
  });
});

describe("meetsTarget", () => {
  it("handles at-least and at-most targets", () => {
    expect(meetsTarget(8, 8, "gte")).toBe(true);
    expect(meetsTarget(7, 8, "gte")).toBe(false);
    expect(meetsTarget(84.9, 85, "lte")).toBe(true);
    expect(meetsTarget(null, 85, "lte")).toBe(false);
    expect(meetsTarget(3, null, "gte")).toBe(true);
  });
});
