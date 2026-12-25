import { describe, expect, it } from "vitest";
import { z } from "zod";
import { goalCreate, isRrule, itemCreate, itemPatch, occurrencePatch, profilePatch, username } from "./schemas";

describe("schemas", () => {
  it("accepts a minimal item and rejects unknown keys", () => {
    expect(itemCreate.safeParse({ kind: "task", title: "Comprar", dtstart: "2026-12-01" }).success).toBe(true);
    expect(itemCreate.safeParse({ kind: "task", title: "x", dtstart: "2026-12-01", user_id: "u" }).success).toBe(false);
  });

  it("mirrors the database rules", () => {
    expect(itemCreate.safeParse({ kind: "task", title: "x", dtstart: "2026-12-01", measure: "value" }).success).toBe(false);
    expect(itemCreate.safeParse({ kind: "habit", title: "x", dtstart: "2026-12-01", rrule: "FREQ=HOURLY" }).success).toBe(false);
    expect(itemCreate.safeParse({ kind: "habit", title: "x", dtstart: "2026-12-01", tzid: "Mars/Base" }).success).toBe(false);
    expect(itemPatch.safeParse({ rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }).success).toBe(true);
  });

  it("only per-occurrence fields can be overridden", () => {
    expect(occurrencePatch.safeParse({ dtstart: "2026-12-01T10:00" }).success).toBe(true);
    expect(occurrencePatch.safeParse({ rrule: "FREQ=DAILY" }).success).toBe(false);
  });

  it("goal ranges must be ordered", () => {
    expect(goalCreate.safeParse({ title: "g", start_date: "2026-02-01", end_date: "2026-01-01" }).success).toBe(false);
    expect(goalCreate.safeParse({ title: "g", start_date: "2026-01-01", end_date: "2026-01-01" }).success).toBe(true);
  });
});

describe("profile schemas", () => {
  it("normalizes usernames and rejects invalid ones", () => {
    expect(username.parse("  Gino_99 ")).toBe("gino_99");
    expect(username.safeParse("ab").success).toBe(false);
    expect(username.safeParse("no spaces").success).toBe(false);
    expect(profilePatch.safeParse({ week_start: 7, quiet_start: "22:30" }).success).toBe(true);
    expect(profilePatch.safeParse({ week_start: 3 }).success).toBe(false);
    expect(profilePatch.safeParse({ quiet_end: "25:00" }).success).toBe(false);
  });
});

// Same lists as supabase/tests/110_odd_data.test.sql: both sides take the same rules.
describe("isRrule", () => {
  it.each([
    "FREQ=DAILY",
    "FREQ=DAILY;INTERVAL=2;COUNT=10",
    "FREQ=WEEKLY;BYDAY=MO,WE,FR",
    "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU;COUNT=999",
    "FREQ=WEEKLY;BYDAY=MO;UNTIL=20260302",
    "FREQ=DAILY;UNTIL=20260202T025959Z",
    "FREQ=MONTHLY;BYMONTHDAY=-1,15",
    "FREQ=MONTHLY;BYDAY=1MO,-1FR,+2TU",
    "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
    "FREQ=YEARLY;BYMONTH=1,12;BYMONTHDAY=25",
    "FREQ=YEARLY;BYYEARDAY=1,-1,200",
    "FREQ=YEARLY;BYWEEKNO=20;BYDAY=MO;WKST=SU",
  ])("takes %s", (rrule) => {
    expect(isRrule(rrule)).toBe(true);
    expect(itemPatch.safeParse({ rrule }).success).toBe(true);
  });

  it.each([
    "",
    "DAILY",
    "FREQ=HOURLY",
    "freq=daily",
    "FREQ=DAILY;",
    "FREQ=DAILY\n",
    "RRULE:FREQ=DAILY",
    "FREQ=DAILY;INTERVAL=0",
    "FREQ=DAILY;INTERVAL=abc",
    "FREQ=DAILY;INTERVAL=10000",
    "FREQ=DAILY;COUNT=0",
    "FREQ=WEEKLY;BYDAY=XX",
    "FREQ=WEEKLY;BYDAY=0MO",
    "FREQ=DAILY;UNTIL=abc",
    "FREQ=DAILY;UNTIL=20261301",
    "FREQ=DAILY;UNTIL=20260231",
    "FREQ=DAILY;UNTIL=20260101T100000",
    "FREQ=DAILY;FREQ=SECONDLY",
    "FREQ=DAILY;COUNT=2;INTERVAL=1;COUNT=3",
    "FREQ=DAILY;BYHOUR=1,2",
    "FREQ=MONTHLY;BYMONTHDAY=0",
    `FREQ=WEEKLY;BYDAY=${"MO,".repeat(200)}MO`,
  ])("refuses %j", (rrule) => {
    expect(isRrule(rrule)).toBe(false);
    expect(itemPatch.safeParse({ rrule }).success).toBe(false);
  });

  it("is published in the API's description", () => {
    expect(JSON.stringify(z.toJSONSchema(itemPatch, { io: "input", unrepresentable: "any" }))).toContain("BYSETPOS=");
  });
});
