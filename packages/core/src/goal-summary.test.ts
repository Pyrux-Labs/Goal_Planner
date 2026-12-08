import { describe, expect, it } from "vitest";
import type { AgendaDay, AgendaItem } from "./agenda";
import { parseDate } from "./dates";
import { summarizeGoals, summaryFrom, type SummaryGoal } from "./goal-summary";

const today = parseDate("2026-03-10");

const goal = (over: Partial<SummaryGoal> = {}): SummaryGoal => ({
  id: "g1",
  start_date: "2026-03-01",
  end_date: "2026-03-31",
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
  goal: goalId ? { id: goalId, title: "Goal", color: null, icon: "target" } : null,
  status: done ? "done" : null,
  done,
});

const day = (date: string, items: AgendaItem[]): AgendaDay => ({ date, habits: items, agenda: [], done: 0, total: 0 });

describe("summaryFrom", () => {
  it("starts at the earliest goal, at most a year back", () => {
    expect(summaryFrom([goal(), goal({ start_date: "2026-02-01" })], today)?.toString()).toBe("2026-02-01");
    expect(summaryFrom([goal({ start_date: "2020-01-01" })], today)?.toString()).toBe("2025-03-10");
    expect(summaryFrom([], today)).toBeNull();
    expect(summaryFrom([goal({ start_date: "2026-04-01" })], today)).toBeNull();
  });
});

describe("summarizeGoals", () => {
  it("counts done occurrences of the goal's items that were due", () => {
    const days = [day("2026-03-08", [item("2026-03-08", true)]), day("2026-03-09", [item("2026-03-09", false), item("2026-03-09", true, null)])];
    const [s] = summarizeGoals({ goals: [goal()], days, today });
    expect(s?.progress).toMatchObject({ kind: "completion", done: 1, expected: 2, ratio: 0.5 });
    expect(s?.daysLeft).toBe(21);
    expect(s?.ended).toBe(false);
  });

  it("marks ended goals and empty ones", () => {
    const [s] = summarizeGoals({ goals: [goal({ end_date: "2026-03-05" })], days: [], today });
    expect(s?.ended).toBe(true);
    expect(s?.daysLeft).toBe(0);
    expect(s?.progress.kind).toBe("empty");
  });
});
