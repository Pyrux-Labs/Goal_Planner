import { describe, expect, it } from "vitest";
import { Temporal } from "./dates";
import { nextFire, outsideQuietHours } from "./reminders";
import type { Series } from "./recurrence";

const at = (iso: string) => Temporal.Instant.from(iso);
const series = (over: Partial<Series>): Series => ({
  id: "s",
  allDay: false,
  dtstart: "2027-03-20T09:00",
  tzid: "Europe/Madrid",
  durationMinutes: 60,
  rrule: "FREQ=DAILY",
  ...over,
});

describe("nextFire", () => {
  it("keeps the local wall time across a spring-forward change", () => {
    // Madrid jumps 02:00 → 03:00 on 28 Mar 2027: UTC+1 before, UTC+2 after.
    const s = series({});
    const before = nextFire({ series: s, offsetMinutes: 60, after: at("2027-03-27T00:00:00Z"), timeZone: "Europe/Madrid" });
    const afterDst = nextFire({ series: s, offsetMinutes: 60, after: at("2027-03-28T00:00:00Z"), timeZone: "Europe/Madrid" });
    expect(before?.fireAt.toString()).toBe("2027-03-27T07:00:00Z"); // 08:00 CET
    expect(afterDst?.fireAt.toString()).toBe("2027-03-28T06:00:00Z"); // 08:00 CEST
    expect(afterDst?.occurrenceDate).toBe("2027-03-28");
  });

  it("handles a fall-back change and a time that happens twice", () => {
    // New York falls back 02:00 → 01:00 on 7 Nov 2027; 01:30 exists twice (earlier one wins).
    const s = series({ dtstart: "2027-11-06T01:30", tzid: "America/New_York" });
    const fire = nextFire({ series: s, offsetMinutes: 0, after: at("2027-11-07T00:00:00Z"), timeZone: "America/New_York" });
    expect(fire?.occurrenceDate).toBe("2027-11-07");
    expect(fire?.fireAt.toString()).toBe("2027-11-07T05:30:00Z"); // 01:30 EDT
  });

  it("moves a non-existent local time forward on spring-forward day", () => {
    const s = series({ dtstart: "2027-03-27T02:30" });
    const fire = nextFire({ series: s, offsetMinutes: 0, after: at("2027-03-27T12:00:00Z"), timeZone: "Europe/Madrid" });
    expect(fire?.occurrenceDate).toBe("2027-03-28");
    expect(fire?.start.toPlainTime().toString()).toBe("03:30:00");
  });

  it("all-day items remind at 09:00 in the user's zone", () => {
    const s = series({ allDay: true, dtstart: "2027-05-10T00:00", rrule: null, durationMinutes: 1440 });
    const fire = nextFire({ series: s, offsetMinutes: 0, after: at("2027-05-01T00:00:00Z"), timeZone: "Pacific/Auckland" });
    expect(fire?.fireAt.toString()).toBe("2027-05-09T21:00:00Z"); // 09:00 NZST (UTC+12)
  });

  it("skips past fires, cancelled and moved occurrences, and ends with the series", () => {
    const s = series({ rrule: "FREQ=DAILY;COUNT=3", dtstart: "2027-06-01T10:00", tzid: "America/Argentina/Buenos_Aires" });
    const exceptions = [
      { occurrenceDate: "2027-06-02", cancelled: true, dtstart: null, durationMinutes: null, title: null, notes: null, location: null },
      { occurrenceDate: "2027-06-03", cancelled: false, dtstart: "2027-06-03T18:00", durationMinutes: null, title: null, notes: null, location: null },
    ];
    const tz = "America/Argentina/Buenos_Aires";
    const next = nextFire({ series: s, exceptions, offsetMinutes: 30, after: at("2027-06-01T13:00:00Z"), timeZone: tz });
    expect(next?.occurrenceDate).toBe("2027-06-03");
    expect(next?.fireAt.toString()).toBe("2027-06-03T20:30:00Z"); // 17:30 ART
    expect(nextFire({ series: s, exceptions, offsetMinutes: 30, after: at("2027-06-03T21:00:00Z"), timeZone: tz })).toBeNull();
  });

  it("finds sparse yearly series", () => {
    const s = series({ dtstart: "2027-01-15T12:00", rrule: "FREQ=YEARLY", tzid: "UTC" });
    expect(nextFire({ series: s, offsetMinutes: 0, after: at("2027-02-01T00:00:00Z"), timeZone: "UTC" })?.occurrenceDate).toBe("2028-01-15");
  });
});

describe("outsideQuietHours", () => {
  const tz = "Europe/Madrid";
  it("pushes a late-night fire to the end of quiet hours, next day", () => {
    expect(outsideQuietHours(at("2027-06-10T21:30:00Z"), tz, "22:00", "08:00").toString()).toBe("2027-06-11T06:00:00Z");
  });
  it("pushes an early-morning fire to the same day", () => {
    expect(outsideQuietHours(at("2027-06-11T04:00:00Z"), tz, "22:00", "08:00").toString()).toBe("2027-06-11T06:00:00Z");
  });
  it("leaves daytime fires and empty windows alone", () => {
    expect(outsideQuietHours(at("2027-06-11T10:00:00Z"), tz, "22:00", "08:00").toString()).toBe("2027-06-11T10:00:00Z");
    expect(outsideQuietHours(at("2027-06-11T23:00:00Z"), tz, "00:00", "00:00").toString()).toBe("2027-06-11T23:00:00Z");
  });
  it("supports windows inside one day and the DST night", () => {
    expect(outsideQuietHours(at("2027-06-11T12:30:00Z"), tz, "14:00", "16:00:00").toString()).toBe("2027-06-11T14:00:00Z");
    // 27→28 Mar: quiet ends 08:00 CEST = 06:00Z.
    expect(outsideQuietHours(at("2027-03-27T23:30:00Z"), tz, "23:00", "08:00").toString()).toBe("2027-03-28T06:00:00Z");
  });
});
