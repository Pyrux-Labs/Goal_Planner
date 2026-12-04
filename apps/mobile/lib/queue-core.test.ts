import { describe, expect, it } from "vitest";
import { drop, isNetworkError, ordered, put, settle, targetOf, type Queue, type QueueOp } from "./queue-core";

const check = (itemId: string, occurrence: string, done: boolean): QueueOp => ({ itemId, occurrence, kind: "entry", done });

describe("offline queue", () => {
  it("keeps one op per occurrence, the last one wins", () => {
    let q: Queue = {};
    q = put(q, check("gym", "2026-12-07", true));
    q = put(q, check("gym", "2026-12-07", false));
    q = put(q, { itemId: "peso", occurrence: "2026-12-07", kind: "value", value: 84.5 });
    expect(Object.keys(q)).toHaveLength(2);
    expect(q[targetOf(check("gym", "2026-12-07", false))]).toEqual(check("gym", "2026-12-07", false));
  });

  it("replays in date order", () => {
    let q: Queue = {};
    q = put(q, check("b", "2026-12-08", true));
    q = put(q, check("a", "2026-12-08", true));
    q = put(q, check("z", "2026-12-07", true));
    expect(ordered(q).map((op) => op.itemId)).toEqual(["z", "a", "b"]);
  });

  it("settling keeps ops that changed while they were being sent", () => {
    const sent = [check("gym", "2026-12-07", true), check("run", "2026-12-07", true)];
    let q: Queue = {};
    for (const op of sent) q = put(q, op);
    q = put(q, check("gym", "2026-12-07", false)); // changed during the flush
    const left = settle(q, sent);
    expect(Object.values(left)).toEqual([check("gym", "2026-12-07", false)]);
  });

  it("drop removes one target", () => {
    const q = put({}, check("gym", "2026-12-07", true));
    expect(drop(q, "gym:2026-12-07")).toEqual({});
  });

  it("only network failures are queued", () => {
    expect(isNetworkError(new TypeError("Network request failed"))).toBe(true);
    expect(isNetworkError(new Error("Network request failed"))).toBe(true);
    expect(isNetworkError(new Error("P0002"))).toBe(false);
  });
});
