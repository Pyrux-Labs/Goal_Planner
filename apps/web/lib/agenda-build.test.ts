import { parseDate } from "@gp/core";
import type { ItemRow } from "@gp/db";
import { describe, expect, it } from "vitest";
import { buildAgenda } from "./agenda-build";

const BA = "America/Argentina/Buenos_Aires";

function item(partial: Partial<ItemRow> & Pick<ItemRow, "id" | "title" | "kind" | "dtstart">): ItemRow {
  return {
    user_id: "u",
    goal_id: null,
    notes: null,
    location: null,
    color: null,
    all_day: !partial.dtstart.includes("T") || partial.dtstart.endsWith("T00:00:00"),
    tzid: BA,
    duration_minutes: 0,
    rrule: null,
    series_end: null,
    span: null,
    measure: "check",
    unit: null,
    daily_target: null,
    target_op: "gte",
    visibility: "private",
    split_from: null,
    deleted_at: null,
    created_at: "",
    updated_at: "",
    ...partial,
  } as ItemRow;
}

const range = { from: parseDate("2026-12-07"), to: parseDate("2026-12-13") };

describe("buildAgenda", () => {
  const items = [
    item({ id: "gym", title: "Gym", kind: "habit", dtstart: "2026-11-02T00:00:00", all_day: true, rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }),
    item({ id: "peso", title: "Peso", kind: "habit", dtstart: "2026-11-01T00:00:00", all_day: true, rrule: "FREQ=DAILY", measure: "value", unit: "kg", daily_target: 85, target_op: "lte" }),
    item({ id: "dentist", title: "Dentista", kind: "event", dtstart: "2026-12-09T10:00:00", all_day: false, duration_minutes: 60, goal_id: "g1" }),
    item({ id: "trip", title: "Viaje", kind: "event", dtstart: "2026-12-11T00:00:00", all_day: true, duration_minutes: 3 * 1440 }),
    item({ id: "call", title: "Llamar", kind: "task", dtstart: "2026-12-09T08:00:00", all_day: false, duration_minutes: 30 }),
  ];
  const days = buildAgenda({
    items,
    exceptions: [
      { item_id: "gym", occurrence_date: "2026-12-11", cancelled: true, dtstart: null, duration_minutes: null, title: null, notes: null, location: null },
    ],
    entries: [
      { item_id: "gym", occurrence_date: "2026-12-09", status: "done", value: null },
      { item_id: "peso", occurrence_date: "2026-12-09", status: "done", value: 86 },
      { item_id: "peso", occurrence_date: "2026-12-10", status: "done", value: 84.5 },
    ],
    goals: [{ id: "g1", title: "Salud", color: "#9db49a" }],
    ...range,
    timeZone: BA,
  });
  const day = (d: string) => {
    const found = days.find((x) => x.date === d);
    if (!found) throw new Error(d);
    return found;
  };

  it("returns every day of the range", () => {
    expect(days.map((d) => d.date)).toEqual([
      "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13",
    ]);
  });

  it("splits habits from the agenda and sorts all-day first, then by time", () => {
    const wed = day("2026-12-09");
    expect(wed.habits.map((h) => h.title)).toEqual(["Gym", "Peso"]);
    expect(wed.agenda.map((a) => [a.title, a.time])).toEqual([
      ["Llamar", "08:00"],
      ["Dentista", "10:00"],
    ]);
    expect(wed.agenda[1]?.endTime).toBe("11:00");
    expect(wed.agenda[1]?.goal?.title).toBe("Salud");
  });

  it("counts tasks and habits, judging value habits by their target", () => {
    expect(day("2026-12-09")).toMatchObject({ done: 1, total: 3 }); // gym ✓, peso 86 > 85 ✗, call ✗
    expect(day("2026-12-10").habits.find((h) => h.itemId === "peso")?.done).toBe(true);
  });

  it("drops cancelled occurrences and spreads multi-day all-day events", () => {
    expect(day("2026-12-11").habits.map((h) => h.itemId)).toEqual(["peso"]);
    for (const d of ["2026-12-11", "2026-12-12", "2026-12-13"]) {
      expect(day(d).agenda.map((a) => a.itemId)).toContain("trip");
    }
  });

  it("shows timed items in the viewer's zone", () => {
    const [auck] = buildAgenda({
      items: [item({ id: "x", title: "Call", kind: "event", dtstart: "2026-12-09T20:00:00", all_day: false, duration_minutes: 60 })],
      exceptions: [],
      entries: [],
      goals: [],
      from: parseDate("2026-12-10"),
      to: parseDate("2026-12-10"),
      timeZone: "Pacific/Auckland",
    });
    expect(auck?.agenda[0]).toMatchObject({ time: "12:00", occurrence: "2026-12-09" });
  });
});
