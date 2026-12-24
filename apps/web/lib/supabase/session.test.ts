import { describe, expect, it } from "vitest";
import { sessionUserId } from "./session";

describe("sessionUserId", () => {
  it("is the person of an app session", () => {
    expect(sessionUserId({ sub: "u1" })).toBe("u1");
  });
  it("is nobody without a session or with a connected AI's token", () => {
    expect(sessionUserId(undefined)).toBeNull();
    expect(sessionUserId({ sub: "u1", client_id: "c1" })).toBeNull();
  });
});
