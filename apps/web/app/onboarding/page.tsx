import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/account/profile-form";
import { ClientMessages } from "@/components/client-messages";
import { getViewer } from "@/lib/profile";
import { timeZoneOptions } from "@/lib/time-zones";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onboarding");
  return { title: t("title") };
}

export default async function OnboardingPage() {
  const { profile } = await getViewer();
  if (profile.username) redirect("/");
  const t = await getTranslations("onboarding");

  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <p className="mb-8 text-sm font-semibold text-gold">Goal Planner</p>
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mb-6 mt-3 text-muted">{t("body")}</p>
      <ClientMessages namespaces={["errors", "onboarding", "settings"]}>
        <ProfileForm
          mode="onboarding"
          username=""
          displayName={profile.display_name ?? ""}
          timezone={profile.timezone}
          weekStart={profile.week_start}
          timeZones={timeZoneOptions(profile.timezone)}
        />
      </ClientMessages>
    </main>
  );
}
