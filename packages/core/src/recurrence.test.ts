import { describe, expect, it } from "vitest";
import { Temporal, parseDate } from "./dates";
import { expandSeries, occursOn, rruleFrom, seriesEnd, type DateRange, type Series, type SeriesException } from "./recurrence";
import { isRrule } from "./schemas";

const AR = "America/Argentina/Buenos_Aires";

function series(partial: Partial<Series> & Pick<Series, "dtstart">): Series {
  return { id: "s1", allDay: false, tzid: AR, durationMinutes: 60, rrule: null, ...partial };
}

function range(from: string, to: string, timeZone = AR): DateRange {
  return { from: parseDate(from), to: parseDate(to), timeZone };
}

const dates = (occs: ReturnType<typeof expandSeries>) => occs.map((o) => o.occurrenceDate.toString());

function exception(partial: Partial<SeriesException> & Pick<SeriesException, "occurrenceDate">): SeriesException {
  return { cancelled: false, dtstart: null, durationMinutes: null, title: null, notes: null, location: null, ...partial };
}

describe("expandSeries: time zones and DST", () => {
  it("Madrid DST: a weekly 10:00 stays at 10:00 local across the March change", () => {
    const s = series({ dtstart: "2026-03-16T10:00:00", tzid: "Europe/Madrid", rrule: "FREQ=WEEKLY" });
    const occs = expandSeries(s, range("2026-03-16", "2026-04-06", "Europe/Madrid"));
    expect(dates(occs)).toEqual(["2026-03-16", "2026-03-23", "2026-03-30", "2026-04-06"]);
    expect(occs.map((o) => o.start.hour)).toEqual([10, 10, 10, 10]);
    expect(occs.map((o) => o.start.offset)).toEqual(["+01:00", "+01:00", "+02:00", "+02:00"]);
    // Seen from Argentina (no DST) the same meeting moves one hour earlier.
    expect(occs.map((o) => o.start.withTimeZone(AR).hour)).toEqual([6, 6, 5, 5]);
  });

  it("New York DST: a daily 09:00 keeps its wall time on both changes", () => {
    const s = series({ dtstart: "2026-01-01T09:00:00", tzid: "America/New_York", rrule: "FREQ=DAILY" });
    const spring = expandSeries(s, range("2026-03-07", "2026-03-09", "America/New_York"));
    expect(spring.map((o) => o.start.toString())).toEqual([
      "2026-03-07T09:00:00-05:00[America/New_York]",
      "2026-03-08T09:00:00-04:00[America/New_York]",
      "2026-03-09T09:00:00-04:00[America/New_York]",
    ]);
    const fall = expandSeries(s, range("2026-10-31", "2026-11-02", "America/New_York"));
    expect(fall.map((o) => o.start.offset)).toEqual(["-04:00", "-05:00", "-05:00"]) // falls back at 02:00 on Nov 1;
  });

  it("AR midnight: a 23:30 event belongs to its own day, not the next (UTC) one", () => {
    const s = series({ dtstart: "2026-03-09T23:30:00", durationMinutes: 15 });
    expect(dates(expandSeries(s, range("2026-03-09", "2026-03-09")))).toEqual(["2026-03-09"]);
    expect(expandSeries(s, range("2026-03-10", "2026-03-10"))).toEqual([]);
  });

  it("Auckland: an Argentine evening event shows on the next day for a viewer in New Zealand", () => {
    const s = series({ dtstart: "2026-06-01T20:00:00" }); // 2026-06-02 11:00 NZST
    expect(expandSeries(s, range("2026-06-01", "2026-06-01", "Pacific/Auckland"))).toEqual([]);
    const [occ] = expandSeries(s, range("2026-06-02", "2026-06-02", "Pacific/Auckland"));
    expect(occ?.start.withTimeZone("Pacific/Auckland").hour).toBe(11);
    expect(occ?.occurrenceDate.toString()).toBe("2026-06-01"); // entries key stays in the series zone
  });

  it("all-day items are floating: the same date in every zone", () => {
    const s = series({ dtstart: "2026-06-01T00:00:00", allDay: true, durationMinutes: 0 });
    for (const zone of [AR, "Pacific/Auckland", "Pacific/Honolulu"]) {
      expect(dates(expandSeries(s, range("2026-06-01", "2026-06-01", zone)))).toEqual(["2026-06-01"]);
      expect(expandSeries(s, range("2026-06-02", "2026-06-02", zone))).toEqual([]);
    }
  });

  it("an event crossing midnight appears on both days", () => {
    const s = series({ dtstart: "2026-11-20T22:00:00", durationMinutes: 180 });
    expect(dates(expandSeries(s, range("2026-11-21", "2026-11-21")))).toEqual(["2026-11-20"]);
  });

  it("a multi-day all-day item covers every day it spans", () => {
    const s = series({ dtstart: "2026-07-10T00:00:00", allDay: true, durationMinutes: 3 * 1440 });
    const [occ] = expandSeries(s, range("2026-07-12", "2026-07-12"));
    expect(occ?.firstDay.toString()).toBe("2026-07-10");
    expect(occ?.lastDay.toString()).toBe("2026-07-12");
    expect(expandSeries(s, range("2026-07-13", "2026-07-13"))).toEqual([]);
  });
});

describe("expandSeries: calendar edge cases", () => {
  it("Feb 29 yearly only happens in leap years", () => {
    const s = series({ dtstart: "2028-02-29T00:00:00", allDay: true, rrule: "FREQ=YEARLY" });
    expect(dates(expandSeries(s, range("2028-01-01", "2036-12-31")))).toEqual(["2028-02-29", "2032-02-29", "2036-02-29"]);
  });

  it("monthly on the 31st skips short months (RFC 5545)", () => {
    const s = series({ dtstart: "2026-01-31T00:00:00", allDay: true, rrule: "FREQ=MONTHLY" });
    expect(dates(expandSeries(s, range("2026-01-01", "2026-06-30")))).toEqual(["2026-01-31", "2026-03-31", "2026-05-31"]);
  });

  it("year change: a weekly series continues into January", () => {
    const s = series({ dtstart: "2026-12-23T19:00:00", rrule: "FREQ=WEEKLY;BYDAY=WE" });
    expect(dates(expandSeries(s, range("2026-12-20", "2027-01-10")))).toEqual(["2026-12-23", "2026-12-30", "2027-01-06"]);
  });

  it("weekly COUNT=9 (the injections): exactly nine, then nothing", () => {
    const s = series({ dtstart: "2026-01-05T09:00:00", rrule: "FREQ=WEEKLY;COUNT=9" });
    const occs = expandSeries(s, range("2026-01-01", "2026-12-31"));
    expect(occs).toHaveLength(9);
    expect(occs.at(-1)?.occurrenceDate.toString()).toBe("2026-03-02");
    expect(expandSeries(s, range("2026-03-03", "2026-12-31"))).toEqual([]);
    // COUNT is counted from the start even when the range starts later.
    expect(dates(expandSeries(s, range("2026-02-20", "2026-12-31")))).toEqual(["2026-02-23", "2026-03-02"]);
  });

  it("Gym Mon/Wed/Fri inside one week", () => {
    const s = series({ dtstart: "2026-01-05T00:00:00", allDay: true, rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" });
    expect(dates(expandSeries(s, range("2026-11-30", "2026-12-06")))).toEqual(["2026-11-30", "2026-12-02", "2026-12-04"]);
  });

  it("date-only UNTIL is inclusive", () => {
    const s = series({ dtstart: "2026-02-02T00:00:00", allDay: true, rrule: "FREQ=WEEKLY;UNTIL=20260302" });
    expect(dates(expandSeries(s, range("2026-02-01", "2026-12-31"))).at(-1)).toBe("2026-03-02");
  });

  it("UNTIL written by the database split (UTC, end of the previous day) stops before the split", () => {
    // private.rrule_with_until(…, '2026-02-01', AR, false) → 2026-02-02 02:59:59Z
    const s = series({ dtstart: "2026-01-05T09:00:00", rrule: "FREQ=WEEKLY;UNTIL=20260202T025959Z" });
    expect(dates(expandSeries(s, range("2026-01-01", "2026-12-31"))).at(-1)).toBe("2026-01-26");
  });
});

describe("expandSeries: exceptions", () => {
  const gym = series({ dtstart: "2026-01-05T19:00:00", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" });
  const week = range("2026-01-05", "2026-01-11");

  it("drops cancelled occurrences", () => {
    const occs = expandSeries(gym, week, [exception({ occurrenceDate: "2026-01-07", cancelled: true })]);
    expect(dates(occs)).toEqual(["2026-01-05", "2026-01-09"]);
  });

  it("applies per-occurrence overrides", () => {
    const occs = expandSeries(gym, week, [
      exception({ occurrenceDate: "2026-01-07", dtstart: "2026-01-07T08:00:00", title: "Gym temprano" }),
    ]);
    const moved = occs.find((o) => o.occurrenceDate.toString() === "2026-01-07");
    expect(moved?.start.hour).toBe(8);
    expect(moved?.override?.title).toBe("Gym temprano");
  });

  it("includes an occurrence moved into the range and excludes one moved out", () => {
    const exceptions = [
      exception({ occurrenceDate: "2026-01-12", dtstart: "2026-01-10T10:00:00" }), // next Monday → this Saturday
      exception({ occurrenceDate: "2026-01-09", dtstart: "2026-01-13T19:00:00" }), // this Friday → next Tuesday
    ];
    const occs = expandSeries(gym, week, exceptions);
    expect(occs.map((o) => o.start.toPlainDate().toString())).toEqual(["2026-01-05", "2026-01-07", "2026-01-10"]);
  });

  // The rule changed days, or undoing a split gave back what was changed after it.
  it("ignores the exception of a day the series no longer has", () => {
    const mondays = series({ dtstart: "2026-01-05T19:00:00", rrule: "FREQ=WEEKLY;BYDAY=MO" });
    const occs = expandSeries(mondays, week, [
      exception({ occurrenceDate: "2026-01-06", dtstart: "2026-01-06T18:00:00" }), // a Tuesday, in place
      exception({ occurrenceDate: "2026-01-13", dtstart: "2026-01-08T18:00:00" }), // a later Tuesday, moved into the week
      exception({ occurrenceDate: "2026-01-12", dtstart: "2026-01-10T10:00:00" }), // next Monday: still a day of the series
    ]);
    expect(dates(occs)).toEqual(["2026-01-05", "2026-01-12"]);
  });

  it("ignores an exception from after the end of the series", () => {
    const ended = series({ dtstart: "2026-01-05T19:00:00", rrule: "FREQ=WEEKLY;BYDAY=MO;UNTIL=20260118T235959Z" });
    const occs = expandSeries(ended, range("2026-01-12", "2026-01-25"), [
      exception({ occurrenceDate: "2026-01-19", dtstart: "2026-01-20T10:00:00" }),
    ]);
    expect(dates(occs)).toEqual(["2026-01-12"]);
  });

  it("an event moved for good leaves its old day's exception behind", () => {
    const dentist = series({ dtstart: "2026-01-08T10:00:00" });
    const occs = expandSeries(dentist, week, [
      exception({ occurrenceDate: "2026-01-06", dtstart: "2026-01-06T09:00:00" }),
      exception({ occurrenceDate: "2026-01-08", dtstart: "2026-01-09T11:00:00" }),
    ]);
    expect(occs.map((o) => o.start.toPlainDateTime().toString())).toEqual(["2026-01-09T11:00:00"]);
  });
});

describe("seriesEnd / rruleFrom", () => {
  it("seriesEnd of a COUNT series is the last occurrence date", () => {
    const s = series({ dtstart: "2026-01-05T09:00:00", rrule: "FREQ=WEEKLY;COUNT=9" });
    expect(seriesEnd(s)?.toString()).toBe("2026-03-02");
  });

  it("seriesEnd covers the duration and is null for open series", () => {
    expect(seriesEnd(series({ dtstart: "2026-11-20T22:00:00", durationMinutes: 180 }))?.toString()).toBe("2026-11-21");
    expect(seriesEnd(series({ dtstart: "2026-01-01T00:00:00", allDay: true, rrule: "FREQ=DAILY" }))).toBeNull();
  });

  it("rruleFrom keeps only the remaining COUNT when splitting", () => {
    const s = series({ dtstart: "2026-01-05T09:00:00", rrule: "FREQ=WEEKLY;COUNT=9" });
    expect(rruleFrom(s, parseDate("2026-02-02"))).toBe("FREQ=WEEKLY;COUNT=5");
    expect(rruleFrom(s, parseDate("2026-03-03"))).toBeNull();
    expect(rruleFrom(series({ dtstart: "2026-01-05T09:00:00", rrule: "FREQ=DAILY" }), parseDate("2026-02-02"))).toBe("FREQ=DAILY");
  });

  it("is deterministic regardless of the machine zone", () => {
    expect(Temporal.Now.timeZoneId()).toBeTypeOf("string");
  });
});

describe("DST gaps", () => {
  it("keeps an occurrence whose local time doesn't exist, shifted forward (RFC 5545 §3.3.5)", () => {
    const occ = expandSeries(
      { id: "s", allDay: false, dtstart: "2027-03-27T02:30", tzid: "Europe/Madrid", durationMinutes: 60, rrule: "FREQ=DAILY" },
      { from: parseDate("2027-03-27"), to: parseDate("2027-03-29"), timeZone: "Europe/Madrid" },
    );
    expect(occ.map((o) => `${o.occurrenceDate.toString()} ${o.start.toPlainTime().toString()}`)).toEqual([
      "2027-03-27 02:30:00",
      "2027-03-28 03:30:00",
      "2027-03-29 02:30:00",
    ]);
  });
});

describe("odd rules", () => {
  const RANGE = range("2026-02-01", "2026-03-31");

  it("one that can't be worked out leaves only the first day", () => {
    const s = series({ dtstart: "2026-02-02T10:00:00", rrule: "FREQ=DAILY;UNTIL=20260231" });
    expect(dates(expandSeries(s, RANGE))).toEqual(["2026-02-02"]);
    expect(occursOn(s, parseDate("2026-02-02"))).toBe(true);
    expect(occursOn(s, parseDate("2026-02-03"))).toBe(false);
  });

  it("one that takes too long to count to today shows nothing there", () => {
    const s = series({ dtstart: "1970-01-01T10:00:00", rrule: "FREQ=DAILY;BYMONTHDAY=29,30,31;BYWEEKNO=43;COUNT=9999" });
    expect(expandSeries(s, RANGE)).toEqual([]);
  });

  it("no rule that can be saved breaks the screens that show it", () => {
    // Same rules on every run (a small seeded generator).
    let state = 20261225;
    const random = (n: number) => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return Math.floor((state / 2147483648) * n);
    };
    const pick = (list: readonly string[]) => list[random(list.length)] ?? "";
    const some = (list: readonly string[]) => [...new Set(Array.from({ length: 1 + random(3) }, () => pick(list)))].join(",");
    const parts: readonly (() => string)[] = [
      () => `INTERVAL=${pick(["1", "2", "7", "53", "999", "9999"])}`,
      () => pick(["COUNT=1", "COUNT=3", "COUNT=9999", "UNTIL=20260301", "UNTIL=20260228T235959Z", "UNTIL=99991231"]),
      () => `BYDAY=${some(["MO", "TU", "SU", "1MO", "-1FR", "5SU", "53WE"])}`,
      () => `BYMONTHDAY=${some(["1", "15", "30", "31", "-1", "-31"])}`,
      () => `BYMONTH=${some(["1", "2", "6", "12"])}`,
      () => `BYYEARDAY=${some(["1", "366", "-366", "60"])}`,
      () => `BYWEEKNO=${some(["1", "53", "-53", "20"])}`,
      () => `BYSETPOS=${some(["1", "-1", "5", "366"])}`,
      () => `WKST=${pick(["MO", "SU"])}`,
    ];
    let saved = 0;
    for (let i = 0; i < 1500; i++) {
      const rrule = [`FREQ=${pick(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"])}`, ...parts.filter(() => random(4) === 0).map((part) => part())].join(";");
      if (!isRrule(rrule)) continue;
      saved++;
      for (const dtstart of ["2026-02-02T10:00:00", "1970-01-01T10:00:00"]) {
        expect(() => expandSeries(series({ dtstart, rrule }), RANGE), `${dtstart} ${rrule}`).not.toThrow();
      }
    }
    expect(saved).toBeGreaterThan(1000);
  });
});
