import { getTranslations } from "next-intl/server";
import { ONBOARDING_STEPS, type OnboardingStep } from "@/lib/onboarding";

/** Five segments; the ones behind are lit. */
export async function OnboardingProgress({ step }: { step: OnboardingStep }) {
  const t = await getTranslations("onboarding");
  const index = ONBOARDING_STEPS.indexOf(step);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-muted">{t("stepOf", { step: index + 1, total: ONBOARDING_STEPS.length })}</span>
      <ol aria-hidden="true" className="grid grid-cols-5 gap-1.5">
        {ONBOARDING_STEPS.map((s, i) => (
          <li key={s} className={`h-1.5 rounded-full ${i <= index ? "bg-ember" : "bg-overlay"}`} />
        ))}
      </ol>
    </div>
  );
}
