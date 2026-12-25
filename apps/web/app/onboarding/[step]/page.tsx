import { GOAL_ICON_GROUPS, todayIn, type GoalIconGroup } from "@gp/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ProfileForm } from "@/components/account/profile-form";
import { GoalStep } from "@/components/onboarding/goal-step";
import { HabitsStep } from "@/components/onboarding/habits-step";
import { OnboardingProgress } from "@/components/onboarding/progress";
import { WelcomeSlides } from "@/components/onboarding/welcome-slides";
import { YearGalaxy } from "@/components/stats/year-galaxy";
import { GoalIcon } from "@/components/ui/goal-icon";
import { SubmitButton } from "@/components/ui/submit-button";
import { finishOnboarding } from "@/lib/onboarding-actions";
import { goalYear, isOnboardingStep, needsProfile, type OnboardingStep } from "@/lib/onboarding";
import { getViewer } from "@/lib/profile";
import { must } from "@/lib/supabase/must";
import { createClient } from "@/lib/supabase/server";
import { timeZoneOptions } from "@/lib/time-zones";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onboarding");
  return { title: t("metaTitle") };
}

function groupOf(icon: string): GoalIconGroup {
  for (const [group, icons] of Object.entries(GOAL_ICON_GROUPS) as [GoalIconGroup, readonly string[]][]) {
    if (icons.includes(icon)) return group;
  }
  return "general";
}

function Frame({ step, title, body, children, wide = false }: { step: OnboardingStep; title?: string; body?: string; children: ReactNode; wide?: boolean }) {
  return (
    <main id="main" className={`mx-auto flex w-full grow flex-col gap-8 px-5 pt-4 pb-16 sm:pt-10 ${wide ? "max-w-3xl" : "max-w-2xl"}`}>
      <OnboardingProgress step={step} />
      {title ? (
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{title}</h1>
          {body ? <p className="max-w-lg text-lg text-muted">{body}</p> : null}
        </div>
      ) : null}
      {children}
    </main>
  );
}

export default async function OnboardingStepPage({ params, searchParams }: PageProps<"/onboarding/[step]">) {
  const { step } = await params;
  if (!isOnboardingStep(step)) notFound();
  const { id: userId, profile } = await getViewer();
  if (profile.onboarded_at && profile.username) redirect("/");
  if (needsProfile(step) && !profile.username) redirect("/onboarding/profile");
  const t = await getTranslations("onboarding");

  if (step === "welcome") {
    return (
      <Frame step={step}>
        <WelcomeSlides />
      </Frame>
    );
  }

  if (step === "profile") {
    return (
      <Frame step={step} title={t("title")} body={t("body")}>
        <div className="rounded-panel border border-line bg-panel/90 p-5 shadow-panel sm:p-7">
          <ProfileForm
            mode="onboarding"
            username={profile.username ?? ""}
            displayName={profile.display_name ?? ""}
            timezone={profile.timezone}
            weekStart={profile.week_start}
            timeZones={timeZoneOptions(profile.timezone)}
          />
        </div>
      </Frame>
    );
  }

  const supabase = await createClient();

  if (step === "goal") {
    return (
      <Frame step={step} title={t("goalTitle", { year: goalYear(todayIn(profile.timezone)) })} body={t("goalBody")} wide>
        <GoalStep />
      </Frame>
    );
  }

  if (step === "habits") {
    const { goal: goalParam } = await searchParams;
    const goalId = typeof goalParam === "string" && /^[0-9a-f-]{36}$/i.test(goalParam) ? goalParam : null;
    const goal = goalId ? must(await supabase.from("goals").select("id, title, color, icon").eq("id", goalId).maybeSingle()) : null;
    const ideas = t(`ideas_${groupOf(goal?.icon ?? "target")}`).split("|");
    return (
      <Frame step={step} title={goal ? t("habitsTitleGoal") : t("habitsTitle")} body={t("habitsBody")}>
        {goal ? (
          <div className="flex items-center gap-3 rounded-panel border border-line bg-panel/90 p-4">
            <GoalIcon icon={goal.icon} color={goal.color} size="md" tone="solid" />
            <span className="font-display text-lg font-semibold">{goal.title}</span>
          </div>
        ) : null}
        <HabitsStep goalId={goal?.id ?? null} ideas={ideas} />
      </Frame>
    );
  }

  // done
  const today = todayIn(profile.timezone);
  const [{ count: goals }, { count: habits }] = await Promise.all([
    supabase.from("goals").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("items").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "habit").is("deleted_at", null),
  ]);
  const ts = await getTranslations("stats");
  return (
    <Frame step={step}>
      <div className="grid items-center gap-8 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex flex-col gap-4">
          <h1 className="font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{t("doneTitle")}</h1>
          {goals === null || habits === null ? null : <p className="text-lg text-muted">{t("doneBody", { goals, habits })}</p>}
          <form action={finishOnboarding} className="mt-2">
            <SubmitButton size="lg">{t("doneSubmit")}</SubmitButton>
          </form>
        </div>
        <YearGalaxy
          year={today.year}
          days={new Map()}
          today={today.toString()}
          label={ts("yearTitle", { year: today.year })}
          className="mx-auto w-full max-w-64"
        />
      </div>
    </Frame>
  );
}
