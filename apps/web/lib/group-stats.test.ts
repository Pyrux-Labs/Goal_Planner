import { Temporal } from "@gp/core";
import { describe, expect, it } from "vitest";
import { groupStats } from "./group-stats";

const d = (s: string) => Temporal.PlainDate.from(s);
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => d(from).add({ days: i }));

describe("groupStats", () => {
  const expected = days("2027-03-01", 5); // 1..5, today = 5
  const today = d("2027-03-05");

  it("ranks by completion, then current streak", () => {
    const { members } = groupStats({
      expected,
      today,
      doneBy: new Map([
        ["ana", new Set(["2027-03-01", "2027-03-02", "2027-03-03", "2027-03-04"])],
        ["beto", new Set(["2027-03-01", "2027-03-03", "2027-03-04", "2027-03-05"])],
        ["caro", new Set(["2027-03-04"])],
      ]),
    });
    expect(members.map((m) => [m.userId, m.completed, m.due, m.current])).toEqual([
      ["ana", 4, 4, 4],
      ["beto", 4, 5, 3],
      ["caro", 1, 4, 1],
    ]);
  });

  it("counts the group streak back from yesterday while today is pending", () => {
    const { groupStreak } = groupStats({
      expected,
      today,
      doneBy: new Map([
        ["ana", new Set(["2027-03-02", "2027-03-03", "2027-03-04"])],
        ["beto", new Set(["2027-03-01", "2027-03-03", "2027-03-04", "2027-03-05"])],
      ]),
    });
    expect(groupStreak).toBe(2);
  });

  it("includes today once everyone is done, and breaks on a miss", () => {
    const all = new Set(["2027-03-04", "2027-03-05"]);
    expect(groupStats({ expected, today, doneBy: new Map([["a", all], ["b", all]]) }).groupStreak).toBe(2);
    expect(groupStats({ expected, today, doneBy: new Map([["a", all], ["b", new Set<string>()]]) }).groupStreak).toBe(0);
  });

  it("follows the expected dates, not calendar days", () => {
    const mwf = [d("2027-03-01"), d("2027-03-03"), d("2027-03-05")];
    const done = new Set(["2027-03-01", "2027-03-03", "2027-03-05"]);
    expect(groupStats({ expected: mwf, today, doneBy: new Map([["a", done]]) }).groupStreak).toBe(3);
  });
});
