import { parseDate, type AgendaDay } from "@gp/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

interface WeekStripProps {
  days: readonly AgendaDay[];
  selected: string;
  today: string;
}

const dayHref = (date: string): Route => `/?d=${date}` as Route;
const arrow = "grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-text";

/** The week as seven days, each with how much of it got done. */
export async function WeekStrip({ days, selected, today }: WeekStripProps) {
  const t = await getTranslations("today");
  const format = await getFormatter();
  const first = days[0]?.date ?? selected;
  const prev = parseDate(first).subtract({ days: 7 }).toString();
  const next = parseDate(first).add({ days: 7 }).toString();

  return (
    <nav aria-label={t("week")} className="flex items-center gap-1 sm:gap-2">
      <Link prefetch href={dayHref(prev)} aria-label={t("prevWeek")} className={arrow}>
        <ChevronLeft className="size-5" strokeWidth={1.75} />
      </Link>
      <ol className="grid min-w-0 grow grid-cols-7 gap-1 sm:gap-2">
        {days.map((day) => {
          const date = parseDate(day.date);
          const js = new Date(Date.UTC(date.year, date.month - 1, date.day));
          const isSelected = day.date === selected;
          const isToday = day.date === today;
          const ratio = day.total === 0 ? 0 : day.done / day.total;
          const full = format.dateTime(js, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
          return (
            <li key={day.date}>
              <Link
                href={dayHref(day.date)}
                aria-current={isSelected ? "date" : undefined}
                aria-label={`${isToday ? `${t("todayPrefix")}, ` : ""}${t("dayLabel", { date: full, done: day.done, total: day.total })}`}
                className={`flex h-20 flex-col items-center justify-center gap-1.5 rounded-panel border transition-colors ${
                  isSelected ? "border-accent/60 bg-raised" : "border-transparent hover:bg-raised/70"
                }`}
              >
                <span className={`text-xs font-bold ${isToday ? "text-accent-text" : "text-faint"}`}>
                  <span className="sm:hidden">{format.dateTime(js, { weekday: "narrow", timeZone: "UTC" })}</span>
                  <span className="hidden first-letter:uppercase sm:inline">{format.dateTime(js, { weekday: "short", timeZone: "UTC" })}</span>
                </span>
                <span className={`tabular font-display text-lg font-semibold ${isToday && !isSelected ? "text-accent-text" : ""}`}>{date.day}</span>
                <span aria-hidden="true" className="h-1 w-7 overflow-hidden rounded-full bg-overlay">
                  <progress
                    max={1}
                    value={ratio}
                    className="block h-full w-full appearance-none bg-transparent [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-accent"
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <Link prefetch href={dayHref(next)} aria-label={t("nextWeek")} className={arrow}>
        <ChevronRight className="size-5" strokeWidth={1.75} />
      </Link>
    </nav>
  );
}
