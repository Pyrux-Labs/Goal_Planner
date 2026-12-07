import { describe, expect, it } from "vitest";
import { expoMessage, expoResult } from "./expo-push";

describe("expo push", () => {
  it("builds a high-priority message on the reminders channel", () => {
    const m = expoMessage("ExponentPushToken[abc]", { title: "Gym", body: "A las 09:00", tag: "r1:2026-12-07", url: "/?d=2026-12-07" });
    expect(m).toMatchObject({ to: "ExponentPushToken[abc]", channelId: "reminders", priority: "high", collapseId: "r1:2026-12-07", data: { url: "/?d=2026-12-07" } });
  });

  it("reads the ticket", () => {
    expect(expoResult(200, { data: { status: "ok", id: "x" } })).toBe("sent");
    expect(expoResult(200, { data: [{ status: "ok", id: "x" }] })).toBe("sent");
    expect(expoResult(200, { data: { status: "error", details: { error: "DeviceNotRegistered" } } })).toBe("gone");
    expect(expoResult(200, { data: { status: "error", details: { error: "MessageRateExceeded" } } })).toBe("failed");
    expect(expoResult(500, null)).toBe("failed");
    expect(expoResult(200, { errors: [{ code: "PUSH_TOO_MANY_EXPERIENCE_IDS" }] })).toBe("failed");
  });
});
