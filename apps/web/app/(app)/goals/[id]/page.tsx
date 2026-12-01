import type { Metadata, Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DeleteGoalForm, GoalForm } from "@/components/goals/goal-form";
import { goalBar } from "@/lib/goal-colors";
import { goalSummaries } from "@/lib/goals";
import { getViewer } from "@/lib/profile";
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
  const { goal, progress } = summary;
  const supabase = await createClient();
  const [{ data: metrics }, { data: items }] = await Promise.all([
    supabase.from("items").select("id, title, unit").eq("measure", "value").is("deleted_at", null).limit(200),
    supabase.from("items").select("id, title, kind").eq("goal_id", id).is("deleted_at", null).order("title").limit(200),
  ]);
  const percent = Math.round(progress.ratio * 100);

  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-28">
      <h1 className="text-[28px] font-bold tracking-tight">{goal.title}</h1>
      <div className="flex flex-col gap-2">
        <progress aria-label={goal.title} max={100} value={percent} className={goalBar(goal.color)} />
        <p className="font-mono text-xs text-muted">{t("progress", { percent })}</p>
      </div>

      <section aria-labelledby="goal-items" className="flex flex-col gap-2 rounded-2xl bg-surface p-5">
        <div className="flex items-center justify-between">
          <h2 id="goal-items" className="text-lg font-semibold">
            {t("items")}
          </h2>
          <Link
            href={`/items/new?goal=${id}&kind=habit` as Route}
            className="flex h-11 items-center rounded-xl px-3 text-sm font-semibold text-accent-text hover:bg-raised"
          >
            + {ti("new")}
          </Link>
        </div>
        {items && items.length > 0 ? (
          <ul className="flex flex-col">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={`/items/${item.id}` as Route} className="flex min-h-11 items-center justify-between gap-3 border-b border-line">
                  <span className="truncate font-semibold">{item.title}</span>
                  <span className="text-xs text-faint">{ti(item.kind === "habit" || item.kind === "event" ? item.kind : "task")}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t("noItems")}</p>
        )}
      </section>

      <h2 className="mt-2 text-lg font-semibold">{t("edit")}</h2>
      <GoalForm
        initial={{
          id,
          title: goal.title,
          description: goal.description ?? "",
          color: goal.color ?? "accent",
          startDate: goal.start_date,
          endDate: goal.end_date,
          metricItemId: goal.metric_item_id ?? "",
          targetValue: goal.target_value === null ? "" : String(goal.target_value),
          direction: goal.direction === "increase" ? "increase" : "decrease",
        }}
        metrics={metrics ?? []}
      />
      <DeleteGoalForm id={id} />
    </main>
  );
}
