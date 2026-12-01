import { describe, expect, it } from "vitest";
import { Temporal, eachDay, parseDate, startOfWeek, todayIn } from "./dates";

describe("todayIn", () => {
  it("v1 bug: at 23:30 in Argentina it is still today, not tomorrow (UTC)", () => {
    const at = Temporal.Instant.from("2026-03-10T02:30:00Z"); // 23:30 on the 9th in AR
    expect(new Date(at.epochMilliseconds).toISOString().slice(0, 10)).toBe("2026-03-10");
    expect(todayIn("America/Argentina/Buenos_Aires", at).toString()).toBe("2026-03-09");
  });

  it("Auckland is already tomorrow when Argentina is still today", () => {
    const at = Temporal.Instant.from("2026-06-01T15:00:00Z");
    expect(todayIn("America/Argentina/Buenos_Aires", at).toString()).toBe("2026-06-01");
    expect(todayIn("Pacific/Auckland", at).toString()).toBe("2026-06-02");
  });
});

describe("parseDate", () => {
  it("v1 bug: 2026-01-01 stays in 2026 regardless of the zone", () => {
    expect(parseDate("2026-01-01").year).toBe(2026);
  });

  it("rejects impossible dates instead of rolling over", () => {
    expect(() => parseDate("2026-02-29")).toThrow();
    expect(parseDate("2028-02-29").day).toBe(29);
  });
});

describe("calendar helpers", () => {
  it("eachDay is inclusive and crosses the year", () => {
    expect(eachDay(parseDate("2026-12-30"), parseDate("2027-01-02")).map(String)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("startOfWeek honours the user's first weekday", () => {
    const thu = parseDate("2026-12-03");
    expect(startOfWeek(thu, 1).toString()).toBe("2026-11-30");
    expect(startOfWeek(thu, 7).toString()).toBe("2026-11-29");
  });
});
