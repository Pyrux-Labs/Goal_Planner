import { parseDate, type AgendaItem } from "@gp/core";
import { describe, expect, it } from "vitest";
import { layoutDay, monthWeeks, weekDays } from "./calendar-layout";

function at(title: string, time: string | null, durationMinutes: number): AgendaItem {
  return {
    key: title, itemId: title, occurrence: "2026-12-01", kind: "event", title, location: null,
    allDay: time === null, time, endTime: null, durationMinutes, recurring: false, goal: null,
    status: null, done: false,
  };
}

describe("monthWeeks", () => {
  it("covers December 2026 from Monday 30 Nov in five weeks, without a week of only January", () => {
    const weeks = monthWeeks(parseDate("2026-12-15"), 1);
    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.[0]?.toString()).toBe("2026-11-30");
    expect(weeks[4]?.[6]?.toString()).toBe("2027-01-03");
  });

  it("keeps six weeks when the month needs them", () => {
    expect(monthWeeks(parseDate("2026-08-10"), 1)).toHaveLength(6);
  });

  it("starts on Sunday when the week does", () => {
    expect(monthWeeks(parseDate("2026-12-15"), 7)[0]?.[0]?.toString()).toBe("2026-11-29");
  });
});

describe("weekDays", () => {
  it("lists the seven days of the week", () => {
    expect(weekDays("2026-12-03", 1)).toEqual([
      "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
    ]);
  });
});

describe("layoutDay", () => {
  it("maps times to quarter-hour rows with a minimum height", () => {
    const [a] = layoutDay([at("Dentista", "10:00", 60)]);
    expect(a).toMatchObject({ row: 41, span: 4, lane: 0, lanes: 1 });
    const [b] = layoutDay([at("Llamada", "11:30", 10)]);
    expect(b).toMatchObject({ row: 47, span: 2 });
  });

  it("puts overlapping items side by side and resets lanes after a gap", () => {
    const placed = layoutDay([
      at("A", "09:00", 120),
      at("B", "10:00", 60),
      at("C", "10:30", 30),
      at("D", "14:00", 60),
      at("Todo el día", null, 0),
    ]);
    const byTitle = Object.fromEntries(placed.map((p) => [p.item.title, p]));
    expect(byTitle.A).toMatchObject({ lane: 0, lanes: 3 });
    expect(byTitle.B).toMatchObject({ lane: 1, lanes: 3 });
    expect(byTitle.C).toMatchObject({ lane: 2, lanes: 3 });
    expect(byTitle.D).toMatchObject({ lane: 0, lanes: 1 });
    expect(placed).toHaveLength(4);
  });

  it("clips items that run past midnight", () => {
    const [late] = layoutDay([at("Guardia", "22:00", 600)]);
    expect(late).toMatchObject({ row: 89, span: 8 });
  });
});
