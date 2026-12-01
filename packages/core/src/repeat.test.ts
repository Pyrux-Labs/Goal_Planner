import { describe, expect, it } from "vitest";
import { fromRrule, shiftByDay, toRrule, type Repeat } from "./repeat";

describe("repeat presets", () => {
  const cases: [Repeat, string | null][] = [
    [{ kind: "none" }, null],
    [{ kind: "daily", interval: 1, count: null }, "FREQ=DAILY"],
    [{ kind: "daily", interval: 3, count: null }, "FREQ=DAILY;INTERVAL=3"],
    [{ kind: "weekly", interval: 1, days: ["MO", "WE", "FR"], count: null }, "FREQ=WEEKLY;BYDAY=MO,WE,FR"],
    [{ kind: "weekly", interval: 1, days: ["MO"], count: 9 }, "FREQ=WEEKLY;BYDAY=MO;COUNT=9"],
    [{ kind: "weekly", interval: 2, days: [], count: null }, "FREQ=WEEKLY;INTERVAL=2"],
    [{ kind: "monthly", interval: 6, count: null }, "FREQ=MONTHLY;INTERVAL=6"],
    [{ kind: "yearly", interval: 1, count: 3 }, "FREQ=YEARLY;COUNT=3"],
  ];

  it.each(cases)("%j ⇄ %s", (repeat, rrule) => {
    expect(toRrule(repeat)).toBe(rrule);
    expect(fromRrule(rrule)).toEqual(repeat);
  });

  it("orders weekdays and keeps unknown rules as custom", () => {
    expect(toRrule({ kind: "weekly", interval: 1, days: ["FR", "MO"], count: null })).toBe("FREQ=WEEKLY;BYDAY=MO,FR");
    expect(fromRrule("FREQ=MONTHLY;BYDAY=1MO")).toEqual({ kind: "custom", rrule: "FREQ=MONTHLY;BYDAY=1MO" });
    expect(fromRrule("FREQ=MONTHLY;BYMONTHDAY=15")).toEqual({ kind: "custom", rrule: "FREQ=MONTHLY;BYMONTHDAY=15" });
    expect(toRrule({ kind: "custom", rrule: " rrule:freq=daily;count=2 " })).toBe("FREQ=DAILY;COUNT=2");
  });
});

describe("shiftByDay", () => {
  it("moves weekdays and keeps them ordered", () => {
    expect(shiftByDay("FREQ=WEEKLY;BYDAY=MO,WE,FR", 1)).toBe("FREQ=WEEKLY;BYDAY=TU,TH,SA");
    expect(shiftByDay("FREQ=WEEKLY;BYDAY=SU;COUNT=3", 1)).toBe("FREQ=WEEKLY;BYDAY=MO;COUNT=3");
    expect(shiftByDay("FREQ=WEEKLY;BYDAY=MO,FR", -1)).toBe("FREQ=WEEKLY;BYDAY=TH,SU");
    expect(shiftByDay("FREQ=MONTHLY;BYDAY=1MO", 2)).toBe("FREQ=MONTHLY;BYDAY=1WE");
  });

  it("leaves rules without BYDAY, nulls and whole weeks alone", () => {
    expect(shiftByDay("FREQ=DAILY", 3)).toBe("FREQ=DAILY");
    expect(shiftByDay(null, 3)).toBeNull();
    expect(shiftByDay("FREQ=WEEKLY;BYDAY=MO", 7)).toBe("FREQ=WEEKLY;BYDAY=MO");
  });
});
