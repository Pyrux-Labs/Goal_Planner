import type { ItemRow } from "@gp/db";
import { describe, expect, it } from "vitest";
import { createPayload, movePlan, parseItemForm, patchEnd, updatePlan, type ItemFormValues } from "./item-form";

const BA = "America/Argentina/Buenos_Aires";

function form(entries: Record<string, string | string[]>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) for (const x of [v].flat()) fd.append(k, x);
  return fd;
}

function values(entries: Record<string, string | string[]>): ItemFormValues {
  const r = parseItemForm(form(entries));
  if (!r.ok) throw new Error(JSON.stringify(r.fields));
  return r.value;
}

const series = {
  id: "s",
  user_id: "u",
  kind: "task",
  title: "Inyección",
  all_day: false,
  dtstart: "2026-11-16T09:00:00",
  tzid: BA,
  duration_minutes: 15,
  rrule: "FREQ=WEEKLY;COUNT=9",
} as ItemRow;

// The 31st of February never comes, so the fifth time doesn't either.
const NEVER = "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=31;COUNT=5";

describe("parseItemForm", () => {
  it("rejects a missing title and a bad time", () => {
    const r = parseItemForm(form({ kind: "task", title: " ", date: "2026-12-01", time: "25:00" }));
    expect(r).toEqual({ ok: false, fields: { title: "required", time: "invalid" } });
  });

  it("reads presets and reminders", () => {
    const v = values({ kind: "habit", title: "Leer", date: "2026-12-01", repeat: "daily", reminder: "" });
    expect(v).toMatchObject({ time: null, durationMinutes: 0, reminder: null });
    expect(v.repeat).toEqual({ kind: "daily", interval: 1, count: null });
  });

  it("refuses repetitions whose end can't be worked out", () => {
    const base = { kind: "task", title: "X", date: "2026-12-01" };
    // The 30th of February never comes, so the third time doesn't either.
    const never = "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30;COUNT=3";
    expect(parseItemForm(form({ ...base, repeat: "custom", rrule: never }))).toEqual({ ok: false, fields: { rrule: "invalid" } });
    expect(parseItemForm(form({ ...base, repeat: "custom", rrule: "FREQ=DAILY;UNTIL=20260231" }))).toEqual({ ok: false, fields: { rrule: "invalid" } });
  });
});

describe("createPayload", () => {
  it("computes series_end for COUNT rules", () => {
    const v = values({ kind: "task", title: "Inyección", date: "2026-12-07", time: "09:00", duration: "15", repeat: "weekly", days: "MO", count: "9" });
    expect(createPayload(v, BA)).toMatchObject({
      all_day: false,
      dtstart: "2026-12-07T09:00:00",
      rrule: "FREQ=WEEKLY;BYDAY=MO;COUNT=9",
      series_end: "2027-02-01",
    });
  });
});

describe("updatePlan", () => {
  const edit = (extra: Record<string, string>) =>
    values({ kind: "task", title: "Inyección", date: "2026-11-30", time: "09:00", duration: "15", repeat: "weekly", count: "9", ...extra });

  it("edits one occurrence with only the fields an exception holds", () => {
    const plan = updatePlan(edit({ time: "10:00" }), series, "this", "2026-11-30");
    expect(plan).toEqual({
      ok: true, scope: "this", occurrence: "2026-11-30",
      patch: { title: "Inyección", notes: null, location: null, dtstart: "2026-11-30T10:00:00", duration_minutes: 15 },
    });
  });

  it("shifts the whole series when the date moves under 'all'", () => {
    const plan = updatePlan(edit({ date: "2026-12-01" }), series, "all", "2026-11-30");
    expect(plan.ok && plan.patch.dtstart).toBe("2026-11-17T09:00:00");
    expect(plan.ok && plan.occurrence).toBeNull();
  });

  it("keeps only the remaining COUNT for 'following'", () => {
    const plan = updatePlan(edit({}), series, "following", "2026-11-30");
    expect(plan.ok && plan.patch.rrule).toBe("FREQ=WEEKLY;COUNT=7");
    expect(plan.ok && plan.patch.series_end).toBe("2027-01-11");
  });

  it("refuses to split repetitions that never end", () => {
    const v = values({ kind: "task", title: "Inyección", date: "2026-11-30" });
    const plan = updatePlan({ ...v, repeat: { kind: "custom", rrule: NEVER } }, { ...series, rrule: NEVER }, "following", "2026-11-30");
    expect(plan).toEqual({ ok: false, error: "invalid" });
  });

  it("treats single items as 'all'", () => {
    const single = { ...series, rrule: null } as ItemRow;
    const plan = updatePlan(values({ kind: "task", title: "x", date: "2026-12-02" }), single, "this", "2026-11-16");
    expect(plan.ok && plan.scope).toBe("all");
  });
});

describe("patchEnd", () => {
  const single = { ...series, dtstart: "2026-12-20T09:00:00", rrule: null } as ItemRow;

  it("works out the last day of the COUNT the patch leaves", () => {
    expect(patchEnd(single, { rrule: "FREQ=DAILY;COUNT=5" }, "all", null)).toEqual({ series_end: "2026-12-24" });
    const daily = { ...single, rrule: "FREQ=DAILY;COUNT=5" } as ItemRow;
    expect(patchEnd(daily, { rrule: "FREQ=DAILY;COUNT=10" }, "all", null)).toEqual({ series_end: "2026-12-29" });
    // The rule stays and its start moves.
    expect(patchEnd(daily, { dtstart: "2027-01-01" }, "all", null)).toEqual({ series_end: "2027-01-05" });
    // From 23:00 on, two hours reach the next day.
    expect(patchEnd(daily, { dtstart: "2026-12-20T23:00", duration_minutes: 120 }, "all", null)).toEqual({ series_end: "2026-12-25" });
  });

  it("reads the scope as the database does", () => {
    const left = { rrule: "FREQ=WEEKLY;COUNT=7" };
    expect(patchEnd(series, left, "following", "2026-11-30")).toEqual({ series_end: "2027-01-11" });
    expect(patchEnd(series, { ...left, dtstart: "2026-12-01T09:00:00" }, "following", "2026-11-30")).toEqual({ series_end: "2027-01-12" });
    // From the first day on it is the whole series, and a one-off is always whole.
    expect(patchEnd(series, { duration_minutes: 30 }, "following", "2026-11-16")).toEqual({ series_end: "2027-01-11" });
    expect(patchEnd(single, { rrule: "FREQ=DAILY;COUNT=5" }, "this", "2026-12-20")).toEqual({ series_end: "2026-12-24" });
    // Nothing to send: one occurrence, or a split the database refuses without its rule.
    expect(patchEnd(series, { dtstart: "2026-11-30T10:00:00" }, "this", "2026-11-30")).toEqual({});
    expect(patchEnd(series, { duration_minutes: 30 }, "following", "2026-11-30")).toEqual({});
  });

  it("leaves other rules to the database", () => {
    expect(patchEnd(series, { rrule: "FREQ=WEEKLY" }, "all", null)).toEqual({});
    expect(patchEnd(series, { rrule: null }, "all", null)).toEqual({});
  });

  it("is null when the repetitions never end", () => {
    expect(patchEnd(single, { rrule: NEVER }, "all", null)).toBeNull();
    expect(patchEnd({ ...series, rrule: NEVER }, { duration_minutes: 30 }, "all", null)).toBeNull();
  });
});

describe("movePlan", () => {
  const gym = { ...series, title: "Gym", dtstart: "2026-11-02T19:00:00", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" } as ItemRow;

  it("moves one occurrence, keeping its time", () => {
    expect(movePlan(gym, "2026-12-07", "2026-12-08", undefined, "this")).toEqual({
      ok: true, scope: "this", occurrence: "2026-12-07", patch: { dtstart: "2026-12-08T19:00:00" },
    });
  });

  it("shifts the whole series and its weekdays under 'all'", () => {
    const plan = movePlan(gym, "2026-12-07", "2026-12-08", "07:30", "all");
    expect(plan.ok && plan.patch).toEqual({ dtstart: "2026-11-03T07:30:00", all_day: false, rrule: "FREQ=WEEKLY;BYDAY=TU,TH,SA" });
  });

  it("starts a new series with the COUNT left under 'following'", () => {
    const plan = movePlan(series, "2026-11-30", "2026-12-01", undefined, "following");
    expect(plan.ok && plan.patch).toMatchObject({ dtstart: "2026-12-01T09:00:00", rrule: "FREQ=WEEKLY;COUNT=7" });
  });

  it("refuses to split repetitions that never end", () => {
    expect(movePlan({ ...series, rrule: NEVER }, "2026-11-30", "2026-12-01", undefined, "following")).toEqual({ ok: false, error: "invalid" });
  });

  it("moves single items whatever the scope", () => {
    const single = { ...series, rrule: null } as ItemRow;
    const plan = movePlan(single, "2026-11-16", "2026-11-20", "11:00", "this");
    expect(plan.ok && plan.scope).toBe("all");
    expect(plan.ok && plan.patch.dtstart).toBe("2026-11-20T11:00:00");
  });
});
