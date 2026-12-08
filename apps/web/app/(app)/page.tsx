import { parseDate, startOfWeek, todayIn, type Temporal } from "@gp/core";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { GoalsPanel } from "@/components/goals/goal-progress-list";
import { AgendaPanel, HabitsPanel } from "@/components/today/day-card";
import { SwipeDay } from "@/components/today/swipe-day";
import { WeekStrip } from "@/components/today/week-strip";
import { buttonClass } from "@/components/ui/button";
import { PageHeader, PageShell } from "@/components/ui/page";
import { getAgenda } from "@/lib/agenda";
import { getViewer } from "@/lib/profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shell");
  return { title: t("today") };
}

function selectedDay(raw: string | string[] | undefined, fallback: Temporal.PlainDate): Temporal.PlainDate {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return fallback;
  try {
    return parseDate(raw);
  } catch {
    return fallback;
  }
}

export default async function TodayPage({ searchParams }: PageProps<"/">) {
  const { id, profile } = await getViewer();
  const { d } = await searchParams;
  const today = todayIn(profile.timezone);
  const selected = selectedDay(d, today);
  const weekStart = startOfWeek(selected, profile.week_start);
  const days = await getAgenda(id, weekStart, weekStart.add({ days: 6 }), profile.timezone);
  const day = days.find((x) => x.date === selected.toString()) ?? { date: selected.toString(), habits: [], agenda: [], done: 0, total: 0 };

  const format = await getFormatter();
  const t = await getTranslations("today");
  const js = new Date(Date.UTC(selected.year, selected.month - 1, selected.day));
  const isToday = selected.equals(today);
  const weekday = format.dateTime(js, { weekday: "long", timeZone: "UTC" });
  const date = format.dateTime(js, {
    day: "numeric",
    month: "long",
    ...(selected.year === today.year ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
  const heading = isToday ? t("todayPrefix") : weekday;

  return (
    <PageShell>
      <PageHeader
        title={<span className="first-letter:uppercase">{heading}</span>}
        subtitle={<span className="first-letter:uppercase">{isToday ? `${weekday}, ${date}` : date}</span>}
        actions={
          isToday ? null : (
            <Link href="/" className={buttonClass({ variant: "secondary", size: "sm" })}>
              {t("backToday")}
            </Link>
          )
        }
      />
      <WeekStrip days={days} selected={selected.toString()} today={today.toString()} />
      <SwipeDay prev={selected.subtract({ days: 1 }).toString()} next={selected.add({ days: 1 }).toString()}>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem] xl:gap-6">
          <div className="order-2 lg:order-1">
            <AgendaPanel day={day} heading={t("agenda")} />
          </div>
          <div className="order-1 flex flex-col gap-5 lg:order-2 xl:gap-6">
            <HabitsPanel day={day} />
            <div className="hidden lg:block">
              <Suspense fallback={<div className="h-64 animate-pulse rounded-panel bg-surface motion-reduce:animate-none" />}>
                <GoalsPanel userId={id} timeZone={profile.timezone} />
              </Suspense>
            </div>
          </div>
        </div>
      </SwipeDay>
    </PageShell>
  );
}
