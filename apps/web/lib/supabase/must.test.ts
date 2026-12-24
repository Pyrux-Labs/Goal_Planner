import { describe, expect, it } from "vitest";
import { must } from "./must";

describe("must", () => {
  it("returns what the read brought, also when it is nothing", () => {
    expect(must({ data: [1, 2], error: null })).toEqual([1, 2]);
    expect(must({ data: null, error: null })).toBeNull();
  });

  it("throws the reason of a failed read", () => {
    expect(() => must({ data: null, error: { message: "permission denied for table goals" } })).toThrow("permission denied for table goals");
  });
});
