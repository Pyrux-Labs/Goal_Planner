import type { GoalIconGroup } from "@gp/core";

/** The first-run steps, in order (app/onboarding/[step]). */
export const ONBOARDING_STEPS = ["welcome", "profile", "goal", "habits", "done"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const isOnboardingStep = (value: string): value is OnboardingStep => (ONBOARDING_STEPS as readonly string[]).includes(value);

/** Where a person resumes: the profile first (it can't be skipped), then the goal. */
export function resumeStep(profile: { username: string | null }): OnboardingStep {
  return profile.username ? "goal" : "welcome";
}

/** Steps that need a username before they can be shown. */
export const needsProfile = (step: OnboardingStep) => step === "goal" || step === "habits" || step === "done";

/** Habit ideas offered after a goal, by the group of its icon (message keys under onboarding.ideas_*). */
export const IDEA_GROUPS: readonly GoalIconGroup[] = ["health", "learning", "career", "money", "creative", "people", "home", "travel", "general"];
