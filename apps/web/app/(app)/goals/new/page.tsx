import { todayIn } from "@gp/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GoalForm } from "@/components/goals/goal-form";
import { getViewer } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("goals");
  return { title: t("new") };
}

export default async function NewGoalPage() {
  const { profile } = await getViewer();
  const t = await getTranslations("goals");
  const supabase = await createClient();
  const { data: metrics } = await supabase
    .from("items")
    .select("id, title, unit")
    .eq("measure", "value")
    .is("deleted_at", null)
    .limit(200);
  const today = todayIn(profile.timezone);

  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-28">
      <h1 className="text-[28px] font-bold tracking-tight">{t("new")}</h1>
      <GoalForm
        initial={{
          id: null,
          title: "",
          description: "",
          color: "accent",
          startDate: today.toString(),
          endDate: today.add({ months: 3 }).toString(),
          metricItemId: "",
          targetValue: "",
          direction: "decrease",
        }}
        metrics={metrics ?? []}
      />
    </main>
  );
}
