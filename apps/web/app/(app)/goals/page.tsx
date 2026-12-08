import type { Metadata, Route } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmberBar } from "@/components/goals/ember-bar";
import { buttonClass } from "@/components/ui/button";
import { GoalIcon } from "@/components/ui/goal-icon";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { goalSummaries } from "@/lib/goals";
import { getViewer } from "@/lib/profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("goals");
  return { title: t("title") };
}

export default async function GoalsPage() {
  const { id, profile } = await getViewer();
  const [summaries, t] = await Promise.all([goalSummaries(id, profile.timezone), getTranslations("goals")]);
  const active = summaries.filter((s) => !s.ended);
  const ended = summaries.filter((s) => s.ended);
  const newLink = (
    <Link href={"/goals/new" as Route} className={buttonClass({ variant: "primary" })}>
      <Plus className="size-4.5" strokeWidth={2.25} />
      {t("new")}
    </Link>
  );

  return (
    <PageShell>
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={newLink} />

      {summaries.length === 0 ? (
        <Panel className="flex flex-col items-start gap-3 py-10">
          <GoalIcon icon="target" color="accent" size="lg" />
          <h2 className="font-display text-xl font-semibold">{t("emptyTitle")}</h2>
          <p className="max-w-md text-muted">{t("emptyBody")}</p>
        </Panel>
      ) : null}

      {active.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {active.map(({ goal, progress, daysLeft }, index) => {
            const percent = Math.round(progress.ratio * 100);
            return (
              // The first goal leads: on wide screens it takes two columns.
              <li key={goal.id} className={index === 0 && active.length > 2 ? "xl:col-span-2" : ""}>
                <Link
                  href={`/goals/${goal.id}` as Route}
                  className="group flex h-full flex-col gap-5 rounded-panel border border-line bg-panel p-5 shadow-panel transition-colors hover:border-ghost sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <GoalIcon icon={goal.icon} color={goal.color} size="lg" tone="solid" />
                    <span className="rounded-full bg-raised px-3 py-1 text-xs font-bold text-muted">{t("daysLeft", { count: daysLeft })}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h2 className="font-display text-xl font-semibold tracking-tight text-balance group-hover:text-accent-text">{goal.title}</h2>
                    {goal.description ? <p className="line-clamp-2 text-sm text-muted">{goal.description}</p> : null}
                  </div>
                  <div className="mt-auto flex flex-col gap-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="tabular font-display text-3xl font-semibold">{progress.kind === "empty" ? "—" : `${String(percent)}%`}</span>
                      <span className="text-right text-xs text-faint">
                        {progress.kind === "empty" ? t("noItems") : t("completion", { done: progress.done, expected: progress.expected })}
                      </span>
                    </div>
                    <EmberBar value={progress.ratio} label={goal.title} size="lg" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}

      {ended.length > 0 ? (
        <section aria-labelledby="ended-goals" className="flex flex-col gap-3">
          <h2 id="ended-goals" className="text-base font-bold text-muted">
            {t("endedTitle")}
          </h2>
          <ul className="flex flex-col divide-y divide-line rounded-panel border border-line bg-panel">
            {ended.map(({ goal, progress }) => (
              <li key={goal.id}>
                <Link href={`/goals/${goal.id}` as Route} className="flex min-h-15 items-center gap-3 px-4 hover:bg-raised/60">
                  <GoalIcon icon={goal.icon} color={goal.color} size="sm" />
                  <span className="min-w-0 grow truncate font-semibold">{goal.title}</span>
                  <span className="tabular text-sm font-bold text-muted">{Math.round(progress.ratio * 100)}%</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageShell>
  );
}
