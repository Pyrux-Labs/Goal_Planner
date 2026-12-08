import { Temporal, parseDate, startOfWeek, todayIn } from "@gp/core";
import type { Metadata, Route } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView, type WeekHeader } from "@/components/calendar/week-view";
import { buttonClass } from "@/components/ui/button";
import { PageShell } from "@/components/ui/page";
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

const iconBtn = "grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-text";
const href = (view: string, d: Temporal.PlainDate) => `/calendar?view=${view}&d=${d.toString()}` as Route;

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const { id, profile } = await getViewer();
  const sp = await searchParams;
  const view = sp.view === "week" ? "week" : "month";
  const tz = profile.timezone;
  const today = todayIn(tz);
  const anchor = anchorOf(sp.d, today);
  const [t, format] = await Promise.all([getTranslations("calendar"), getFormatter()]);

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
    <PageShell>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <h1 className="mr-2 font-display text-title font-semibold tracking-tight first-letter:uppercase md:text-hero">{title}</h1>
        <div className="flex items-center gap-1">
          <Link prefetch href={href(view, prev)} aria-label={view === "month" ? t("prevMonth") : t("prevWeek")} className={iconBtn}>
            <ChevronLeft className="size-5" strokeWidth={1.75} />
          </Link>
          <Link prefetch href={href(view, next)} aria-label={view === "month" ? t("nextMonth") : t("nextWeek")} className={iconBtn}>
            <ChevronRight className="size-5" strokeWidth={1.75} />
          </Link>
          <Link href={href(view, today)} className={buttonClass({ variant: "secondary", size: "sm", className: "ml-1" })}>
            {t("today")}
          </Link>
        </div>
        <nav aria-label={t("view")} className="ml-auto hidden rounded-full border border-line bg-raised p-1 sm:flex">
          {(["month", "week"] as const).map((v) => (
            <Link
              key={v}
              href={href(v, anchor)}
              aria-current={view === v ? "page" : undefined}
              className="flex h-9 items-center rounded-full px-4 text-sm font-bold text-muted transition-colors aria-[current=page]:bg-text aria-[current=page]:text-bg"
            >
              {t(v)}
            </Link>
          ))}
        </nav>
      </header>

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

    </PageShell>
  );
}
