import { parseDate, startOfWeek, todayIn, type Temporal } from "@gp/core";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { DayCard } from "@/components/today/day-card";
import { QuickAdd } from "@/components/today/quick-add";
import { SwipeDay } from "@/components/today/swipe-day";
import { WeekStrip } from "@/components/today/week-strip";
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
  const locale = await getLocale();
  const js = new Date(Date.UTC(selected.year, selected.month - 1, selected.day));
  const month = format.dateTime(js, {
    month: "long",
    ...(selected.year === today.year ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
  const heading = format.dateTime(js, { weekday: "long", day: "numeric", timeZone: "UTC" });
  const t = await getTranslations("today");

  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-col gap-3 px-3 pt-2 pb-40 sm:pb-28">
      <div className="flex items-center justify-between px-1">
        <h1 className="text-[28px] font-bold tracking-tight first-letter:uppercase">{month}</h1>
        {selected.equals(today) ? null : (
          <Link href="/" className="flex h-11 items-center rounded-xl px-3 text-sm font-semibold text-accent-text hover:bg-raised">
            {t("backToday")}
          </Link>
        )}
      </div>
      <WeekStrip days={days} selected={selected.toString()} today={today.toString()} />
      <SwipeDay prev={selected.subtract({ days: 1 }).toString()} next={selected.add({ days: 1 }).toString()}>
        <DayCard day={day} heading={selected.equals(today) ? `${t("todayPrefix")}, ${heading}` : heading} />
      </SwipeDay>
      <div className="fixed inset-x-0 bottom-[76px] z-10 mx-auto w-full max-w-xl px-4 sm:bottom-4">
        <QuickAdd key={selected.toString()} date={selected.toString()} locale={locale === "en" ? "en" : "es"} />
      </div>
    </main>
  );
}
