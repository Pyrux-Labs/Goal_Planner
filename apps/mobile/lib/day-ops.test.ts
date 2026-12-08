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
    status: null,
    done: false,
    ...partial,
  };
}

const day: AgendaDay = {
  date: "2026-12-07",
  habits: [item({ itemId: "gym", kind: "habit" }), item({ itemId: "read", kind: "habit" })],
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
});
