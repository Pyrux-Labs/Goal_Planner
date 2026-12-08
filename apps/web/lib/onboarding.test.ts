import { describe, expect, it } from "vitest";
import { isOnboardingStep, needsProfile, resumeStep } from "./onboarding";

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
