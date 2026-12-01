import { describe, expect, it } from "vitest";
import { metricProgress } from "./goal-progress";

describe("metricProgress", () => {
  it("measures the way from the first value to the target", () => {
    expect(metricProgress({ start: 92, current: 88.5, target: 85, direction: "decrease" })).toBeCloseTo(0.5);
    expect(metricProgress({ start: 10, current: 15, target: 20, direction: "increase" })).toBeCloseTo(0.5);
  });

  it("is complete once the target is reached and never negative", () => {
    expect(metricProgress({ start: 92, current: 84, target: 85, direction: "decrease" })).toBe(1);
    expect(metricProgress({ start: 92, current: 95, target: 85, direction: "decrease" })).toBe(0);
    expect(metricProgress({ start: null, current: null, target: 85, direction: "decrease" })).toBe(0);
  });
});
