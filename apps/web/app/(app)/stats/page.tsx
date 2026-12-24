import { Temporal, periodStats, todayIn, toOccurrences, type PeriodStats } from "@gp/core";
import type { Metadata, Route } from "next";
import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Paywall } from "@/components/payments/paywall";
import { YearGalaxy, type GalaxyDay } from "@/components/stats/year-galaxy";
import { PageShell } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { EmberBar } from "@/components/goals/ember-bar";
import { getAgenda } from "@/lib/agenda";
import { getViewer } from "@/lib/profile";

import { must } from "@/lib/supabase/must";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("stats");
  return { title: t("title") };
}

const utc = (d: Temporal.PlainDate) => new Date(Date.UTC(d.year, d.month - 1, d.day));
const iconBtn = "grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-text";
const pct = (n: number) => `${String(Math.round(n * 100))}%`;

function monthOf(raw: string | string[] | undefined, fallback: Temporal.PlainYearMonth) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}$/.test(raw)) return fallback;
  try {
    return Temporal.PlainYearMonth.from(raw);
  } catch {
    return fallback;
  }
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse gap-1">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tabular font-display text-3xl font-semibold first-letter:uppercase">{value}</dd>
    </div>
  );
}

function byMonth(stats: PeriodStats) {
  const months = new Map<string, { due: number; completed: number }>();
  for (const d of stats.daily) {
    const key = d.date.slice(0, 7);
    const m = months.get(key) ?? { due: 0, completed: 0 };
    m.due += d.due;
    m.completed += d.completed;
    months.set(key, m);
  }
  return [...months.entries()].map(([month, m]) => ({ month, ...m, completion: m.due === 0 ? 0 : m.completed / m.due }));
}

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  const { id, profile } = await getViewer();
  const sp = await searchParams;
  const tz = profile.timezone;
  const today = todayIn(tz);
  const month = monthOf(sp.m, today.toPlainYearMonth());
  const from = month.toPlainDate({ day: 1 });
  const to = month.toPlainDate({ day: month.daysInMonth });
  const supabase = await createClient();

  const [t, format, days, entitled] = await Promise.all([
    getTranslations("stats"),
    getFormatter(),
    // 90 days of history so streaks don't restart on the 1st.
    getAgenda(id, from.subtract({ days: 90 }), to, tz),
    supabase.rpc("has_entitlement", { p_entitlement: "annual_stats" }).then(must),
  ]);
  const stats = periodStats({ occurrences: toOccurrences(days), from, to, today });
  // The year sky covers the calendar year up to today.
  const yearFrom = Temporal.PlainDate.from({ year: today.year, month: 1, day: 1 });
  const year = entitled
    ? periodStats({ occurrences: toOccurrences(await getAgenda(id, yearFrom, today, tz)), from: yearFrom, to: today, today })
    : null;

  const prev = month.subtract({ months: 1 }).toString();
  const next = month.add({ months: 1 }).toString();
  const weekdayName = (iso: number, style: "long" | "short") =>
    format.dateTime(new Date(Date.UTC(2024, 0, iso)), { weekday: style, timeZone: "UTC" }); // 2024-01-01 = Monday
  const title = format.dateTime(utc(from), { month: "long", year: "numeric", timeZone: "UTC" });
  const short = (date: string) => format.dateTime(utc(Temporal.PlainDate.from(date)), { day: "numeric", month: "long", timeZone: "UTC" });
  const galaxyDays = new Map<string, GalaxyDay>((year?.daily ?? []).map((d) => [d.date, d]));
  const fullDays = (year?.daily ?? []).filter((d) => d.due > 0 && d.completion === 1).length;
  const bestStreak = stats.items.reduce((best, i) => Math.max(best, i.streak.best), 0);

  return (
    <PageShell>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-2 font-display text-title font-semibold tracking-tight md:text-hero">{t("title")}</h1>
      </header>

      <Panel aria-labelledby="year" className="overflow-hidden">
        {year ? (
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <YearGalaxy
              year={today.year}
              days={galaxyDays}
              today={today.toString()}
              label={t("yearLabel", { completed: year.completed, due: year.due })}
              describe={(date, day) => `${short(date)}: ${day && day.due > 0 ? `${String(day.completed)}/${String(day.due)}` : "—"}`}
              className="mx-auto w-full max-w-lg"
            />
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 id="year" className="font-display text-2xl font-semibold">
                  {t("yearTitle", { year: today.year })}
                </h2>
                <p className="text-sm text-muted">{t("yearBody")}</p>
              </div>
              <dl className="grid grid-cols-2 gap-5 lg:grid-cols-1">
                <Fact label={t("fullDays")} value={String(fullDays)} />
                <Fact label={t("yearCompletion")} value={year.due === 0 ? "—" : pct(year.completion)} />
              </dl>
              <ul className="grid grid-cols-6 gap-x-2 gap-y-3">
                {byMonth(year).map((m) => (
                  <li key={m.month} className="flex flex-col items-center gap-1">
                    <span className="tabular text-xs font-bold">{m.due === 0 ? "—" : pct(m.completion)}</span>
                    <span className="text-[11px] text-faint first-letter:uppercase">
                      {format.dateTime(utc(Temporal.PlainDate.from(`${m.month}-01`)), { month: "short", timeZone: "UTC" })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <h2 id="year" className="font-display text-xl font-semibold">
              {t("lockedTitle")}
            </h2>
            <Paywall checkout={sp.checkout === "done" || sp.checkout === "failed" ? sp.checkout : null} />
          </div>
        )}
      </Panel>

      <section aria-labelledby="month-title" className="flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <h2 id="month-title" className="mr-2 font-display text-2xl font-semibold first-letter:uppercase">
            {title}
          </h2>
          <Link prefetch href={`/stats?m=${prev}` as Route} aria-label={t("prevMonth")} className={iconBtn}>
            <ChevronLeft className="size-5" strokeWidth={1.75} />
          </Link>
          <Link prefetch href={`/stats?m=${next}` as Route} aria-label={t("nextMonth")} className={iconBtn}>
            <ChevronRight className="size-5" strokeWidth={1.75} />
          </Link>
        </div>

        {stats.due === 0 ? (
          <Panel>
            <p className="font-semibold">{t("noData")}</p>
            <p className="text-sm text-muted">{t("noDataBody")}</p>
          </Panel>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <div className="flex flex-col gap-5">
              <Panel>
                <dl className="grid grid-cols-2 gap-5">
                  <Fact label={t("completion")} value={pct(stats.completion)} />
                  <Fact label={t("done")} value={`${String(stats.completed)}/${String(stats.due)}`} />
                  <Fact label={t("bestDay")} value={stats.bestWeekday === null ? "—" : weekdayName(stats.bestWeekday, "long")} />
                  <Fact label={t("bestStreak")} value={String(bestStreak)} />
                </dl>
              </Panel>
              <Panel aria-labelledby="weekdays">
                <h3 id="weekdays" className="mb-4 text-base font-bold">
                  {t("byWeekday")}
                </h3>
                <ul className="flex flex-col gap-3">
                  {stats.byWeekday.map((w) => (
                    <li key={w.weekday} className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-3 text-sm">
                      <span className={`font-semibold first-letter:uppercase ${w.weekday === stats.bestWeekday ? "text-accent-text" : "text-muted"}`}>
                        {weekdayName(w.weekday, "short")}
                      </span>
                      <EmberBar value={w.completion} label={weekdayName(w.weekday, "long")} />
                      <span className="tabular text-right text-xs font-bold text-muted">{w.due === 0 ? "—" : pct(w.completion)}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>

            <Panel aria-labelledby="items" pad="none" className="overflow-hidden">
              <h3 id="items" className="px-5 pt-5 pb-2 text-base font-bold sm:px-6">
                {t("items")}
              </h3>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-faint">
                  <tr>
                    <th scope="col" className="px-5 py-2 font-semibold sm:px-6">
                      {t("name")}
                    </th>
                    <th scope="col" className="py-2 text-right font-semibold">
                      %
                    </th>
                    <th scope="col" className="py-2 text-right font-semibold">
                      {t("streak")}
                    </th>
                    <th scope="col" className="px-5 py-2 text-right font-semibold sm:px-6">
                      {t("best")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.items.map((i) => (
                    <tr key={i.itemId} className="border-t border-line">
                      <th scope="row" className="max-w-0 truncate px-5 py-3 text-left font-semibold sm:px-6">
                        {i.title}
                      </th>
                      <td className="tabular py-3 text-right font-semibold">{i.due === 0 ? "—" : pct(i.completion)}</td>
                      <td className="tabular py-3 text-right font-semibold text-gold">
                        <span className="inline-flex items-center gap-1">
                          {i.streak.current > 0 ? <Flame className="size-3.5" strokeWidth={2} /> : null}
                          {i.streak.current}
                        </span>
                      </td>
                      <td className="tabular px-5 py-3 text-right text-muted sm:px-6">{i.streak.best}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
        )}
      </section>
    </PageShell>
  );
}
