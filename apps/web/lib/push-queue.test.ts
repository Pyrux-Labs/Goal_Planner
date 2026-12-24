import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PushPayload, PushResult } from "./push";
import { sendToAll, type Device } from "./push-queue";

const device = (user: string, n = 0): Device => ({ id: `${user}-${String(n)}`, user_id: user, kind: "webpush", endpoint: "https://push.test", keys: null });
const payload = (title: string): PushPayload => ({ title, body: "", tag: title, url: "/" });
const after = (ms: number, result: PushResult) => new Promise<PushResult>((resolve) => setTimeout(() => { resolve(result); }, ms));

describe("sendToAll", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("doesn't make anyone wait for somebody else's dead devices", async () => {
    const people = Array.from({ length: 30 }, (_, i) => `user${String(i)}`);
    const devices = [...Array.from({ length: 20 }, (_, i) => device("slow", i)), ...people.map((p) => device(p))];
    const payloads = new Map([["slow", ["a", "b", "c"].map(payload)]]);
    for (const p of people) payloads.set(p, [payload("a")]);
    const start = Date.now();
    const arrived = new Map<string, number>();
    const send = vi.fn(async (d: Device) => {
      if (d.user_id === "slow") return after(10_000, "failed");
      const result = await after(150, "sent");
      arrived.set(d.user_id, Date.now() - start);
      return result;
    });
    const run = sendToAll(devices, payloads, send);
    await vi.runAllTimersAsync();

    expect(await run).toEqual({ sent: 30, gone: [] });
    expect(Math.max(...arrived.values())).toBe(150);
    // Two tries per dead device, all of them at the same time.
    expect(send.mock.calls.filter(([d]) => d.user_id === "slow")).toHaveLength(40);
    expect(Date.now() - start).toBe(20_000);
  });

  // A run's 200 notifications, spread in the ways that take longest.
  it.each([
    [200, 1],
    [100, 2],
    [66, 3],
  ])("ends within the minute when nobody's device answers (%i people, %i each)", async (count, each) => {
    const people = Array.from({ length: count }, (_, i) => `user${String(i)}`);
    const theirs = Array.from({ length: each }, (_, i) => payload(String(i)));
    const start = Date.now();
    const run = sendToAll(people.map((p) => device(p)), new Map(people.map((p) => [p, theirs])), () => after(10_000, "failed"));
    await vi.runAllTimersAsync();
    expect((await run).sent).toBe(0);
    expect(Date.now() - start).toBeLessThan(60_000);
  });

  it("goes on after one failure and stops at two in a row", async () => {
    const results: PushResult[] = ["failed", "sent", "failed", "failed", "sent"];
    const send = vi.fn(() => after(10, results[send.mock.calls.length - 1] ?? "sent"));
    const run = sendToAll([device("ana")], new Map([["ana", ["a", "b", "c", "d", "e"].map(payload)]]), send);
    await vi.runAllTimersAsync();
    expect(await run).toEqual({ sent: 1, gone: [] });
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("keeps each device's order and reports the ones to forget", async () => {
    const seen: string[] = [];
    const run = sendToAll([device("ana", 1), device("ana", 2)], new Map([["ana", [payload("first"), payload("second")]]]), async (d, p) => {
      seen.push(`${d.id} ${p.title}`);
      return after(10, d.id === "ana-2" ? "gone" : "sent");
    });
    await vi.runAllTimersAsync();
    expect(await run).toEqual({ sent: 2, gone: ["ana-2"] });
    expect(seen).toEqual(["ana-1 first", "ana-2 first", "ana-1 second"]);
  });
});
