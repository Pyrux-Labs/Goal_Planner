import type { AgendaDay, AgendaItem } from "@gp/core";
import { describe, expect, it } from "vitest";
import { applyOps } from "./day-ops";

function item(partial: Partial<AgendaItem> & Pick<AgendaItem, "itemId" | "kind">): AgendaItem {
  return {
    key: `${partial.itemId}:2026-12-07`,
    occurrence: "2026-12-07",
    title: partial.itemId,
    location: null,
    allDay: true,
    time: null,
    endTime: null,
    durationMinutes: 0,
    recurring: true,
    goal: null,
    measure: "check",
    unit: null,
    dailyTarget: null,
    targetOp: "gte",
    status: null,
    value: null,
    done: false,
    ...partial,
  };
}

const day: AgendaDay = {
  date: "2026-12-07",
  habits: [item({ itemId: "gym", kind: "habit" }), item({ itemId: "peso", kind: "habit", measure: "value", dailyTarget: 85, targetOp: "lte" })],
  agenda: [item({ itemId: "dentist", kind: "event" })],
  done: 0,
  total: 2,
};

describe("applyOps", () => {
  it("returns the same day without ops", () => {
    expect(applyOps(day, [])).toBe(day);
  });

  it("marks checks and recounts progress (events don't count)", () => {
    const next = applyOps(day, [{ itemId: "gym", occurrence: "2026-12-07", kind: "entry", done: true }]);
    expect(next.habits[0]?.done).toBe(true);
    expect(next.done).toBe(1);
    expect(next.total).toBe(2);
  });

  it("values meet the target with its operator", () => {
    const over = applyOps(day, [{ itemId: "peso", occurrence: "2026-12-07", kind: "value", value: 86 }]);
    expect(over.habits[1]?.done).toBe(false);
    const under = applyOps(day, [{ itemId: "peso", occurrence: "2026-12-07", kind: "value", value: 84.5 }]);
    expect(under.habits[1]?.done).toBe(true);
    expect(under.habits[1]?.value).toBe(84.5);
  });

  it("clearing a value undoes it", () => {
    const cleared = applyOps(day, [{ itemId: "peso", occurrence: "2026-12-07", kind: "value", value: null }]);
    expect(cleared.habits[1]?.done).toBe(false);
    expect(cleared.habits[1]?.status).toBe("undone");
  });
});
