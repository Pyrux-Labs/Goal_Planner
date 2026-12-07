import type { Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { GoalIcon } from "@/components/ui/goal-icon";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { goalSummaries } from "@/lib/goals";
import { EmberBar } from "./ember-bar";

/** Compact goals with progress, for the side of Today. */
export async function GoalsPanel({ userId, timeZone }: { userId: string; timeZone: string }) {
  const [summaries, t] = await Promise.all([goalSummaries(userId, timeZone), getTranslations("goals")]);
  const active = summaries.filter((s) => !s.ended).slice(0, 5);
  return (
    <Panel aria-labelledby="goals-heading">
      <PanelHeader
        id="goals-heading"
        title={t("title")}
        action={
          <Link href="/goals" className="rounded-control px-2 py-1 text-sm font-bold text-accent-text hover:bg-raised">
            {t("seeAll")}
          </Link>
        }
      />
      {active.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted">{t("emptyShort")}</p>
          <Link href={"/goals/new" as Route} className="text-sm font-bold text-accent-text hover:underline">
            {t("new")}
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {active.map(({ goal, progress }) => {
            const percent = Math.round(progress.ratio * 100);
            return (
              <li key={goal.id}>
                <Link href={`/goals/${goal.id}` as Route} className="group flex items-center gap-3 rounded-control">
                  <GoalIcon icon={goal.icon} color={goal.color} size="md" />
                  <span className="flex min-w-0 grow flex-col gap-2">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-bold group-hover:text-accent-text">{goal.title}</span>
                      <span className="tabular shrink-0 text-xs font-bold text-muted">{progress.kind === "empty" ? "—" : `${String(percent)}%`}</span>
                    </span>
                    <EmberBar value={progress.ratio} label={goal.title} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
