import type { Metadata, Route } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { EmberBar } from "@/components/goals/ember-bar";
import { DeleteGoalForm, GoalForm } from "@/components/goals/goal-form";
import { buttonClass } from "@/components/ui/button";
import { GoalIcon } from "@/components/ui/goal-icon";
import { PageShell } from "@/components/ui/page";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { goalSummaries } from "@/lib/goals";
import { getViewer } from "@/lib/profile";
import { must } from "@/lib/supabase/must";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("goals");
  return { title: t("edit") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function GoalPage({ params }: PageProps<"/goals/[id]">) {
  const viewer = await getViewer();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [[summary], t, ti] = await Promise.all([
    goalSummaries(viewer.id, viewer.profile.timezone, id),
    getTranslations("goals"),
    getTranslations("items"),
  ]);
  if (!summary) notFound();
  const { goal, progress, daysLeft, ended } = summary;
  const supabase = await createClient();
  const items = must(
    await supabase.from("items").select("id, title, kind").eq("goal_id", id).is("deleted_at", null).order("title").limit(200),
  );
  const percent = Math.round(progress.ratio * 100);

  return (
    <PageShell width="medium">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <GoalIcon icon={goal.icon} color={goal.color} size="lg" tone="solid" />
        <div className="flex min-w-0 grow flex-col gap-1">
          <h1 className="font-display text-title font-semibold tracking-tight text-balance md:text-hero">{goal.title}</h1>
          <p className="text-muted">{ended ? t("ended") : t("daysLeft", { count: daysLeft })}</p>
        </div>
      </header>

      <Panel className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="tabular font-display text-4xl font-semibold">{progress.kind === "empty" ? "—" : `${String(percent)}%`}</span>
          <span className="text-sm text-muted">
            {progress.kind === "empty" ? t("noItems") : t("completion", { done: progress.done, expected: progress.expected })}
          </span>
        </div>
        <EmberBar value={progress.ratio} label={goal.title} size="lg" />
      </Panel>

      <Panel aria-labelledby="goal-items">
        <PanelHeader
          id="goal-items"
          title={t("items")}
          action={
            <Link href={`/items/new?goal=${id}&kind=habit` as Route} className={buttonClass({ variant: "ghost", size: "sm" })}>
              <Plus className="size-4" strokeWidth={2.25} />
              {ti("new")}
            </Link>
          }
        />
        {items.length > 0 ? (
          <ul className="-mx-2 flex flex-col">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/items/${item.id}` as Route}
                  className="flex min-h-12 items-center justify-between gap-3 rounded-control px-2 transition-colors hover:bg-raised/60"
                >
                  <span className="truncate font-semibold">{item.title}</span>
                  <span className="shrink-0 rounded-full bg-raised px-2.5 py-0.5 text-xs font-semibold text-muted">
                    {ti(item.kind === "habit" || item.kind === "event" ? item.kind : "task")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t("noItems")}</p>
        )}
      </Panel>

      <h2 className="mt-4 font-display text-xl font-semibold">{t("edit")}</h2>
      <GoalForm
        initial={{
          id,
          title: goal.title,
          description: goal.description ?? "",
          color: goal.color ?? "accent",
          icon: goal.icon,
          startDate: goal.start_date,
          endDate: goal.end_date,
        }}
      />
      <DeleteGoalForm id={id} />
    </PageShell>
  );
}
