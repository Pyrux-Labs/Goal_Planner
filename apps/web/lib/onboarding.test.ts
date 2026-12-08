import { describe, expect, it } from "vitest";
import { goalYear, isOnboardingStep, needsProfile, resumeStep } from "./onboarding";

describe("onboarding steps", () => {
  it("resumes at the profile until there is a username", () => {
    expect(resumeStep({ username: null })).toBe("welcome");
    expect(resumeStep({ username: "gino" })).toBe("goal");
  });

  it("guards the steps after the profile", () => {
    expect(needsProfile("welcome")).toBe(false);
    expect(needsProfile("profile")).toBe(false);
    expect(needsProfile("habits")).toBe(true);
  });

  it("only knows its five steps", () => {
    expect(isOnboardingStep("goal")).toBe(true);
    expect(isOnboardingStep("admin")).toBe(false);
  });
});

describe("goalYear", () => {
  it("aims at this year until November, the next one in December", () => {
    expect(goalYear({ year: 2026, month: 1 })).toBe(2026);
    expect(goalYear({ year: 2026, month: 11 })).toBe(2026);
    expect(goalYear({ year: 2026, month: 12 })).toBe(2027);
  });
});
