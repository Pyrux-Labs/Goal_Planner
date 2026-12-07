import { todayIn } from "@gp/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GoalForm } from "@/components/goals/goal-form";
import { PageHeader, PageShell } from "@/components/ui/page";
import { getViewer } from "@/lib/profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("goals");
  return { title: t("new") };
}

export default async function NewGoalPage() {
  const { profile } = await getViewer();
  const t = await getTranslations("goals");
  const today = todayIn(profile.timezone);

  return (
    <PageShell width="medium">
      <PageHeader title={t("new")} subtitle={t("newSubtitle")} />
      <GoalForm
        initial={{
          id: null,
          title: "",
          description: "",
          color: "accent",
          icon: "target",
          startDate: today.toString(),
          // A goal is a year-long promise by default.
          endDate: today.with({ month: 12, day: 31 }).toString(),
        }}
      />
    </PageShell>
  );
}
