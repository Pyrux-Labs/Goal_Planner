import { Temporal, parseDate, startOfWeek, todayIn } from "@gp/core";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView, type WeekHeader } from "@/components/calendar/week-view";
import { QuickAdd } from "@/components/today/quick-add";
import { getAgenda } from "@/lib/agenda";
import { monthWeeks } from "@/lib/calendar-layout";
import { getViewer } from "@/lib/profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("calendar");
  return { title: t("title") };
}

const utc = (d: Temporal.PlainDate) => new Date(Date.UTC(d.year, d.month - 1, d.day));

function anchorOf(raw: string | string[] | undefined, fallback: Temporal.PlainDate) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return fallback;
  try {
    return parseDate(raw);
  } catch {
    return fallback;
  }
}

const iconBtn = "flex size-11 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-text";
const href = (view: string, d: Temporal.PlainDate) => `/calendar?view=${view}&d=${d.toString()}` as Route;

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const { id, profile } = await getViewer();
  const sp = await searchParams;
  const view = sp.view === "week" ? "week" : "month";
  const tz = profile.timezone;
  const today = todayIn(tz);
  const anchor = anchorOf(sp.d, today);
  const [t, format, locale] = await Promise.all([getTranslations("calendar"), getFormatter(), getLocale()]);

  const weeks = monthWeeks(anchor, profile.week_start);
  const weekStart = startOfWeek(anchor, profile.week_start);
  const from = view === "month" ? (weeks[0]?.[0] ?? anchor) : weekStart;
  const to = view === "month" ? (weeks[5]?.[6] ?? anchor) : weekStart.add({ days: 6 });
  const days = await getAgenda(id, from, to, tz);

  const prev = view === "month" ? anchor.with({ day: 1 }).subtract({ months: 1 }) : anchor.subtract({ weeks: 1 });
  const next = view === "month" ? anchor.with({ day: 1 }).add({ months: 1 }) : anchor.add({ weeks: 1 });
  const title =
    view === "month"
      ? format.dateTime(utc(anchor), { month: "long", year: "numeric", timeZone: "UTC" })
      : format.dateTimeRange(utc(weekStart), utc(weekStart.add({ days: 6 })), { day: "numeric", month: "short", timeZone: "UTC" });

  const now = Temporal.Now.zonedDateTimeISO(tz);
  const headers: WeekHeader[] = days.map((d) => {
    const date = parseDate(d.date);
    return {
      date: d.date,
      weekday: format.dateTime(utc(date), { weekday: "short", timeZone: "UTC" }),
      day: date.day,
      label: format.dateTime(utc(date), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
    };
  });

  return (
    <main id="main" className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-3 pt-2 pb-40 sm:pb-28">
      <div className="flex flex-wrap items-center gap-2 px-1">
        <h1 className="mr-1 text-[22px] font-bold tracking-tight first-letter:uppercase sm:text-2xl">{title}</h1>
        <div className="flex">
          <Link prefetch href={href(view, prev)} aria-label={view === "month" ? t("prevMonth") : t("prevWeek")} className={iconBtn}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M10 3.5L5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            </svg>
          </Link>
          <Link prefetch href={href(view, next)} aria-label={view === "month" ? t("nextMonth") : t("nextWeek")} className={iconBtn}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            </svg>
          </Link>
        </div>
        <Link href={href(view, today)} className="flex h-9 items-center rounded-lg border border-line px-3 text-[13px] font-medium hover:bg-raised">
          {t("today")}
        </Link>
        <nav aria-label={t("view")} className="ml-auto hidden rounded-[10px] bg-raised p-[3px] sm:flex">
          {(["month", "week"] as const).map((v) => (
            <Link
              key={v}
              href={href(v, anchor)}
              aria-current={view === v ? "page" : undefined}
              className="flex h-[38px] items-center rounded-lg px-3 text-[13px] font-medium text-muted aria-[current=page]:bg-overlay aria-[current=page]:font-semibold aria-[current=page]:text-text"
            >
              {t(v)}
            </Link>
          ))}
        </nav>
      </div>

      {view === "month" ? (
        <MonthView
          weeks={weeks}
          days={new Map(days.map((d) => [d.date, d]))}
          month={anchor.month}
          today={today.toString()}
          selected={anchor.toString()}
          label={title}
        />
      ) : (
        <WeekView days={days} headers={headers} today={today.toString()} nowMinutes={now.hour * 60 + now.minute} />
      )}

      <div className="fixed inset-x-0 bottom-[76px] z-10 mx-auto w-full max-w-xl px-4 sm:bottom-4">
        <QuickAdd date={anchor.toString()} locale={locale === "en" ? "en" : "es"} />
      </div>
    </main>
  );
}
