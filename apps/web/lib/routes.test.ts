import { describe, expect, it } from "vitest";
import { isGuestOnlyPath, isPublicPath, safeNext } from "./routes";

describe("routes", () => {
  it("knows which paths need a session", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/legal/privacy")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/settings")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
  });

  it("guest-only screens", () => {
    expect(isGuestOnlyPath("/signup")).toBe(true);
    expect(isGuestOnlyPath("/reset")).toBe(false);
  });

  it("safeNext blocks open redirects", () => {
    expect(safeNext("/settings?tab=1")).toBe("/settings?tab=1");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("/\u0009/evil.com")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});
