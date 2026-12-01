import { describe, expect, it } from "vitest";
import { goalCreate, itemCreate, itemPatch, occurrencePatch, profilePatch, username } from "./schemas";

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
