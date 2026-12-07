import { describe, expect, it } from "vitest";
import type { AgendaDay, AgendaItem } from "./agenda";
import { parseDate } from "./dates";
import { summarizeGoals, summaryFrom, type SummaryGoal } from "./goal-summary";

const today = parseDate("2026-03-10");

const goal = (over: Partial<SummaryGoal> = {}): SummaryGoal => ({
  id: "g1",
  start_date: "2026-03-01",
  end_date: "2026-03-31",
  metric_item_id: null,
  target_value: null,
  direction: null,
  ...over,
});

const item = (date: string, done: boolean, goalId: string | null = "g1"): AgendaItem => ({
  key: `i1:${date}`,
  itemId: "i1",
  occurrence: date,
  kind: "habit",
  title: "Run",
  location: null,
  allDay: true,
  time: null,
  endTime: null,
  durationMinutes: 0,
  recurring: true,
  goal: goalId ? { id: goalId, title: "Goal", color: null } : null,
  measure: "check",
  unit: null,
  dailyTarget: null,
  targetOp: "gte",
  status: done ? "done" : null,
  value: null,
  done,
});

const day = (date: string, items: AgendaItem[]): AgendaDay => ({ date, habits: items, agenda: [], done: 0, total: 0 });

describe("summaryFrom", () => {
  it("starts at the earliest goal without a metric, at most a year back", () => {
    expect(summaryFrom([goal(), goal({ start_date: "2026-02-01" })], today)?.toString()).toBe("2026-02-01");
    expect(summaryFrom([goal({ start_date: "2020-01-01" })], today)?.toString()).toBe("2025-03-10");
    expect(summaryFrom([goal({ metric_item_id: "m1" })], today)).toBeNull();
    expect(summaryFrom([goal({ start_date: "2026-04-01" })], today)).toBeNull();
  });
});

describe("summarizeGoals", () => {
  it("counts done occurrences of the goal's items that were due", () => {
    const days = [day("2026-03-08", [item("2026-03-08", true)]), day("2026-03-09", [item("2026-03-09", false), item("2026-03-09", true, null)])];
    const [s] = summarizeGoals({ goals: [goal()], days, values: [], units: [], today });
    expect(s?.progress).toMatchObject({ kind: "completion", done: 1, expected: 2, ratio: 0.5 });
    expect(s?.daysLeft).toBe(21);
    expect(s?.ended).toBe(false);
  });

  it("measures metric goals from the habit's values since the start", () => {
    const g = goal({ metric_item_id: "m1", target_value: 85, direction: "decrease" });
    const values = [
      { item_id: "m1", occurrence_date: "2026-02-20", value: 99 },
      { item_id: "m1", occurrence_date: "2026-03-01", value: 92 },
      { item_id: "m1", occurrence_date: "2026-03-09", value: 88.5 },
    ];
    const [s] = summarizeGoals({ goals: [g], days: [], values, units: [{ id: "m1", unit: "kg" }], today });
    expect(s?.unit).toBe("kg");
    expect(s?.progress.kind).toBe("metric");
    expect(s?.progress.ratio).toBeCloseTo(0.5);
    expect(s?.progress.current).toBe(88.5);
  });

  it("marks ended goals and empty ones", () => {
    const [s] = summarizeGoals({ goals: [goal({ end_date: "2026-03-05" })], days: [], values: [], units: [], today });
    expect(s?.ended).toBe(true);
    expect(s?.daysLeft).toBe(0);
    expect(s?.progress.kind).toBe("empty");
  });
});
