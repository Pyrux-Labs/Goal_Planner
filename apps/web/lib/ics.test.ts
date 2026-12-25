import { describe, expect, it } from "vitest";
import { buildIcs, type IcsException, type IcsItem } from "./ics";

const BA = "America/Argentina/Buenos_Aires";
const base = { notes: null, location: null, duration_minutes: 60, rrule: null };

/** One day of a series; without values of its own it says the same as the series. */
function day(item_id: string, occurrence_date: string, partial: Partial<IcsException> = {}): IcsException {
  return { item_id, occurrence_date, cancelled: false, dtstart: null, duration_minutes: null, title: null, notes: null, location: null, ...partial };
}

describe("buildIcs", () => {
  it("exports a weekly series with its rule and cancelled occurrences", () => {
    const ics = buildIcs(
      [{ ...base, id: "a", title: "Gym", all_day: false, dtstart: "2026-01-05T19:00:00", tzid: "America/Argentina/Buenos_Aires", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }],
      [day("a", "2026-01-07", { cancelled: true })],
    );
    expect(ics).toContain("SUMMARY:Gym");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR");
    // Same wall time whatever the server zone is (CI and Vercel run in UTC).
    expect(ics).toContain("DTSTART;TZID=America/Argentina/Buenos_Aires:20260105T190000");
    expect(ics).toContain("DTEND;TZID=America/Argentina/Buenos_Aires:20260105T200000");
    expect(ics).toContain("EXDATE;TZID=America/Argentina/Buenos_Aires:20260107T190000");
  });

  it("exports all-day items as dates", () => {
    const ics = buildIcs([{ ...base, id: "b", title: "Viaje", all_day: true, dtstart: "2026-07-10T00:00:00", tzid: "UTC", duration_minutes: 3 * 1440 }], []);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260710");
    expect(ics).toContain("DTEND;VALUE=DATE:20260713");
  });
});

describe("buildIcs all-day exdates", () => {
  it("uses date EXDATEs for all-day series", () => {
    const ics = buildIcs(
      [{ ...base, id: "c", title: "Agua", all_day: true, dtstart: "2026-01-01T00:00:00", tzid: "UTC", rrule: "FREQ=DAILY" }],
      [day("c", "2026-01-03", { cancelled: true })],
    );
    expect(ics).toContain("EXDATE;VALUE=DATE:20260103");
  });
});

describe("buildIcs: a day changed on its own", () => {
  const gym: IcsItem = { ...base, id: "a", title: "Gym", all_day: false, dtstart: "2026-01-05T19:00:00", tzid: BA, rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" };
  const trip: IcsItem = { ...base, id: "c", title: "Agua", all_day: true, dtstart: "2026-01-01T00:00:00", tzid: "UTC", duration_minutes: 1440, rrule: "FREQ=DAILY" };
  const events = (ics: string) => ics.split("BEGIN:VEVENT").slice(1);

  it("is a second event that says which day it replaces", () => {
    const [series, moved, ...rest] = events(buildIcs([gym], [day("a", "2026-01-07", { dtstart: "2026-01-08T20:30:00", duration_minutes: 30, title: "Gym con Ana" })]));
    expect(rest).toEqual([]);
    expect(series).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR");
    expect(series).not.toContain("RECURRENCE-ID");
    expect(series).not.toContain("EXDATE");
    expect(moved).toContain("UID:a\r\n");
    // The day as the series has it, at the series' time.
    expect(moved).toContain(`RECURRENCE-ID;TZID=${BA}:20260107T190000`);
    expect(moved).toContain(`DTSTART;TZID=${BA}:20260108T203000`);
    expect(moved).toContain(`DTEND;TZID=${BA}:20260108T210000`);
    expect(moved).toContain("SUMMARY:Gym con Ana");
    expect(moved).not.toContain("RRULE");
  });

  it("keeps the series' values it doesn't change", () => {
    const [, renamed] = events(buildIcs([{ ...gym, location: "Club" }], [day("a", "2026-01-09", { title: "Piernas" })]));
    expect(renamed).toContain(`RECURRENCE-ID;TZID=${BA}:20260109T190000`);
    expect(renamed).toContain(`DTSTART;TZID=${BA}:20260109T190000`);
    expect(renamed).toContain(`DTEND;TZID=${BA}:20260109T200000`);
    expect(renamed).toContain("SUMMARY:Piernas");
    expect(renamed).toContain("LOCATION:Club");
  });

  it("goes by dates in an all-day series", () => {
    const [, moved] = events(buildIcs([trip], [day("c", "2026-01-03", { dtstart: "2026-01-04T00:00:00" })]));
    expect(moved).toContain("RECURRENCE-ID;VALUE=DATE:20260103");
    expect(moved).toContain("DTSTART;VALUE=DATE:20260104");
    expect(moved).toContain("DTEND;VALUE=DATE:20260105");
  });

  it("doesn't count when the series no longer has that day", () => {
    // A Tuesday, left from before the rule changed.
    expect(events(buildIcs([gym], [day("a", "2026-01-06", { title: "Viejo" })]))).toHaveLength(1);
  });

  it("changes or removes an item that doesn't repeat", () => {
    const once = { ...gym, rrule: null };
    const [changed, ...rest] = events(buildIcs([once], [day("a", "2026-01-05", { dtstart: "2026-01-06T08:00:00" })]));
    expect(rest).toEqual([]);
    expect(changed).toContain(`DTSTART;TZID=${BA}:20260106T080000`);
    expect(changed).not.toContain("RECURRENCE-ID");
    expect(events(buildIcs([once], [day("a", "2026-01-05", { cancelled: true })]))).toEqual([]);
  });
});
