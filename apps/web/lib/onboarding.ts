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


/**
 * The year the first goal aims at: this one, or the next once December starts
 * (three weeks is not a year). The goal still starts today.
 */
export const goalYear = (today: { year: number; month: number }) => (today.month === 12 ? today.year + 1 : today.year);
