import { describe, expect, it } from "vitest";
import { parseLaunchMode } from "./launch-mode";

describe("parseLaunchMode", () => {
  it("accepts live in any case", () => {
    expect(parseLaunchMode("live")).toBe("live");
    expect(parseLaunchMode(" LIVE ")).toBe("live");
  });

  it("falls back to soon for anything else", () => {
    expect(parseLaunchMode(undefined)).toBe("soon");
    expect(parseLaunchMode("")).toBe("soon");
    expect(parseLaunchMode("lvie")).toBe("soon");
    expect(parseLaunchMode("soon")).toBe("soon");
  });
});
