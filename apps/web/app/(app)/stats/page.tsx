import { Temporal, periodStats, startOfWeek, todayIn, type PeriodStats } from "@gp/core";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ValueChart } from "@/components/stats/value-chart";
import { Paywall } from "@/components/payments/paywall";
import { YearHeatmap } from "@/components/stats/year-heatmap";
import { getAgenda } from "@/lib/agenda";
import type { AgendaItem } from "@/lib/agenda-build";
import { goalBar } from "@/lib/goal-colors";
import { getViewer } from "@/lib/profile";
import { toOccurrences } from "@/lib/stat-occurrences";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("stats");
  return { title: t("title") };
}

const utc = (d: Temporal.PlainDate) => new Date(Date.UTC(d.year, d.month - 1, d.day));
const iconBtn = "flex size-11 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-text";
const pct = (n: number) => `${String(Math.round(n * 100))}%`;

function monthOf(raw: string | string[] | undefined, fallback: Temporal.PlainYearMonth) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}$/.test(raw)) return fallback;
  try {
    return Temporal.PlainYearMonth.from(raw);
  } catch {
    return fallback;
  }
}

function Tile({ label, value, sub, wide = false }: { label: string; value: string; sub?: string; wide?: boolean }) {
  return (
    <div className={`flex flex-col-reverse gap-1 rounded-2xl bg-surface p-4 ${wide ? "col-span-2 sm:col-span-1" : ""}`}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-mono text-2xl font-medium">
        {value}
        {sub ? <span className="ml-2 font-sans text-xs text-faint">{sub}</span> : null}
      </dd>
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
    supabase.rpc("has_entitlement", { p_entitlement: "annual_stats" }).then((r) => r.data === true),
  ]);
  const stats = periodStats({ occurrences: toOccurrences(days), from, to, today });
  const meta = new Map<string, AgendaItem>();
  for (const d of days) for (const i of [...d.habits, ...d.agenda]) meta.set(i.itemId, i);

  const yearFrom = startOfWeek(today.subtract({ days: 364 }), profile.week_start);
  const year = entitled
    ? periodStats({ occurrences: toOccurrences(await getAgenda(id, yearFrom, today, tz)), from: yearFrom, to: today, today })
    : null;

  const prev = month.subtract({ months: 1 }).toString();
  const next = month.add({ months: 1 }).toString();
  const weekdayName = (iso: number, style: "long" | "short") =>
    format.dateTime(new Date(Date.UTC(2024, 0, iso)), { weekday: style, timeZone: "UTC" }); // 2024-01-01 = Monday
  const title = format.dateTime(utc(from), { month: "long", year: "numeric", timeZone: "UTC" });
  const valueItems = stats.items.filter((i) => meta.get(i.itemId)?.measure === "value" && i.values.length > 0);
  const short = (date: string) => format.dateTime(utc(Temporal.PlainDate.from(date)), { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <main id="main" className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-2 pb-28">
      <div className="flex items-center gap-2">
        <h1 className="mr-1 text-[22px] font-bold tracking-tight first-letter:uppercase sm:text-2xl">{title}</h1>
        <Link prefetch href={`/stats?m=${prev}` as Route} aria-label={t("prevMonth")} className={iconBtn}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3.5L5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </svg>
        </Link>
        <Link prefetch href={`/stats?m=${next}` as Route} aria-label={t("nextMonth")} className={iconBtn}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </svg>
        </Link>
      </div>

      {stats.due === 0 ? (
        <div className="flex flex-col gap-1 rounded-[22px] bg-surface p-6">
          <p className="font-semibold">{t("noData")}</p>
          <p className="text-sm text-muted">{t("noDataBody")}</p>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Tile label={t("completion")} value={pct(stats.completion)} />
            <Tile label={t("done")} value={`${String(stats.completed)}/${String(stats.due)}`} />
            <Tile wide label={t("bestDay")} value={stats.bestWeekday === null ? "—" : weekdayName(stats.bestWeekday, "long")} />
          </dl>

          <section aria-labelledby="weekdays" className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
            <h2 id="weekdays" className="text-lg font-semibold">
              {t("byWeekday")}
            </h2>
            <ul className="flex flex-col gap-2">
              {stats.byWeekday.map((w) => (
                <li key={w.weekday} className="grid grid-cols-[3rem_1fr_3rem] items-center gap-3 text-sm">
                  <span className="text-muted first-letter:uppercase">{weekdayName(w.weekday, "short")}</span>
                  <progress aria-label={weekdayName(w.weekday, "long")} max={100} value={Math.round(w.completion * 100)} className={goalBar(w.weekday === stats.bestWeekday ? "accent" : "gold")} />
                  <span className="text-right font-mono text-xs text-muted">{w.due === 0 ? "—" : pct(w.completion)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="items" className="flex flex-col gap-2 rounded-2xl bg-surface p-5">
            <h2 id="items" className="text-lg font-semibold">
              {t("items")}
            </h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th scope="col" className="py-2 font-medium">
                    {t("name")}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    %
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    {t("streak")}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    {t("best")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.items.map((i) => (
                  <tr key={i.itemId} className="border-t border-line">
                    <th scope="row" className="max-w-0 truncate py-2.5 text-left font-semibold">
                      {i.title}
                    </th>
                    <td className="py-2.5 text-right font-mono">{i.due === 0 ? "—" : pct(i.completion)}</td>
                    <td className="py-2.5 text-right font-mono text-gold">{i.streak.current}</td>
                    <td className="py-2.5 text-right font-mono text-muted">{i.streak.best}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {valueItems.map((i) => {
        const m = meta.get(i.itemId);
        const first = i.values[0];
        const last = i.values.at(-1);
        const unit = m?.unit ? ` ${m.unit}` : "";
        const num = (v: number) => format.number(v, { maximumFractionDigits: 2 });
        const target = m?.dailyTarget ?? null;
        return (
          <section key={i.itemId} aria-labelledby={`chart-${i.itemId}`} className="flex flex-col gap-2 rounded-2xl bg-surface p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id={`chart-${i.itemId}`} className="text-lg font-semibold">
                {i.title}
              </h2>
              {last ? <span className="font-mono text-2xl">{`${num(last.value)}${unit}`}</span> : null}
            </div>
            <ValueChart
              values={i.values}
              target={target}
              label={t("chartLabel", {
                title: i.title,
                first: first ? `${num(first.value)}${unit}` : "—",
                last: last ? `${num(last.value)}${unit}` : "—",
                target: target === null ? "" : t("chartTarget", { target: `${num(target)}${unit}` }),
              })}
              targetLabel={target === null ? "" : t("target", { value: num(target) })}
              firstLabel={first ? short(first.date) : ""}
              lastLabel={last ? short(last.date) : ""}
            />
          </section>
        );
      })}

      <section aria-labelledby="year" className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
        <h2 id="year" className="text-lg font-semibold">
          {year ? t("year") : t("lockedTitle")}
        </h2>
        {year ? (
          <>
            <YearHeatmap daily={year.daily} label={t("yearLabel", { completed: year.completed, due: year.due })} />
            <h3 className="mt-2 text-sm font-semibold text-muted">{t("trend")}</h3>
            <ul className="grid grid-cols-6 gap-2 sm:grid-cols-12">
              {byMonth(year).slice(-12).map((m) => (
                <li key={m.month} className="flex flex-col items-center gap-1">
                  <span className="font-mono text-[11px]">{m.due === 0 ? "—" : pct(m.completion)}</span>
                  <span className="text-[11px] text-faint first-letter:uppercase">
                    {format.dateTime(utc(Temporal.PlainDate.from(`${m.month}-01`)), { month: "short", timeZone: "UTC" })}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Paywall checkout={sp.checkout === "done" || sp.checkout === "failed" ? sp.checkout : null} />
        )}
      </section>
    </main>
  );
}
