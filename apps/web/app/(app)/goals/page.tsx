import type { Metadata, Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { goalBar, goalBg } from "@/lib/goal-colors";
import { goalSummaries } from "@/lib/goals";
import { getViewer } from "@/lib/profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("goals");
  return { title: t("title") };
}

export default async function GoalsPage() {
  const { id, profile } = await getViewer();
  const [summaries, t, format] = await Promise.all([
    goalSummaries(id, profile.timezone),
    getTranslations("goals"),
    getFormatter(),
  ]);

  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-28">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold tracking-tight">{t("title")}</h1>
        <Link
          href={"/goals/new" as Route}
          className="flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-strong"
        >
          {t("new")}
        </Link>
      </div>

      {summaries.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-[22px] bg-surface p-6">
          <p className="font-semibold">{t("emptyTitle")}</p>
          <p className="text-sm text-muted">{t("emptyBody")}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {summaries.map(({ goal, progress, unit, daysLeft, ended }) => {
            const percent = Math.round(progress.ratio * 100);
            return (
              <li key={goal.id}>
                <Link href={`/goals/${goal.id}` as Route} className="flex flex-col gap-3 rounded-[22px] bg-surface p-5 hover:bg-raised">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${goalBg(goal.color)}`} />
                      <h2 className="truncate text-lg font-semibold">{goal.title}</h2>
                    </div>
                    <span className="shrink-0 text-xs text-faint">
                      {ended ? t("ended") : t("daysLeft", { count: daysLeft })}
                    </span>
                  </div>
                  <progress aria-label={goal.title} max={100} value={percent} className={goalBar(goal.color)} />
                  <p className="font-mono text-xs text-muted">
                    {t("progress", { percent })}
                    {" · "}
                    {progress.kind === "metric"
                      ? progress.current === null
                        ? t("noData")
                        : t("metricNow", {
                            current: format.number(progress.current, { maximumFractionDigits: 2 }),
                            unit: unit ?? "",
                            target: format.number(goal.target_value ?? 0, { maximumFractionDigits: 2 }),
                          })
                      : progress.kind === "empty"
                        ? t("noItems")
                        : t("completion", { done: progress.done, expected: progress.expected })}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
