import { describe, expect, it } from "vitest";
import { galaxyLevel, galaxyPoints } from "./galaxy";

describe("galaxyPoints", () => {
  it("starts near the center and ends on the outer ring", () => {
    const points = galaxyPoints(365, 100);
    expect(points).toHaveLength(365);
    const first = points[0];
    const last = points.at(-1);
    expect(first && Math.hypot(first.x, first.y)).toBeCloseTo(10, 1);
    expect(last && Math.hypot(last.x, last.y)).toBeCloseTo(100, 1);
  });

  it("keeps consecutive days apart (no clumps)", () => {
    const points = galaxyPoints(366, 180);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      if (!a || !b) continue;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(4);
    }
  });
});

describe("galaxyLevel", () => {
  it("separates future, empty and done days", () => {
    expect(galaxyLevel(undefined, true)).toBe("future");
    expect(galaxyLevel({ due: 0, completion: 0 }, false)).toBe("empty");
    expect(galaxyLevel({ due: 3, completion: 0 }, false)).toBe(0);
    expect(galaxyLevel({ due: 3, completion: 0.5 }, false)).toBe(2);
    expect(galaxyLevel({ due: 3, completion: 1 }, false)).toBe(4);
  });
});
