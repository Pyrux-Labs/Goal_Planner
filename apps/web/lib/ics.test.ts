import { describe, expect, it } from "vitest";
import { buildIcs } from "./ics";

const base = { notes: null, location: null, duration_minutes: 60, rrule: null };

describe("buildIcs", () => {
  it("exports a weekly series with its rule and cancelled occurrences", () => {
    const ics = buildIcs(
      [{ ...base, id: "a", title: "Gym", all_day: false, dtstart: "2026-01-05T19:00:00", tzid: "America/Argentina/Buenos_Aires", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }],
      [{ item_id: "a", occurrence_date: "2026-01-07", cancelled: true }],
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
      [{ item_id: "c", occurrence_date: "2026-01-03", cancelled: true }],
    );
    expect(ics).toContain("EXDATE;VALUE=DATE:20260103");
  });
});
