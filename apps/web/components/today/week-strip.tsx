import type { Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { parseDate } from "@gp/core";
import type { AgendaDay } from "@/lib/agenda-build";

interface WeekStripProps {
  days: readonly AgendaDay[];
  selected: string;
  today: string;
}

const dayHref = (date: string): Route => `/?d=${date}` as Route;

function Dots({ day }: { day: AgendaDay }) {
  const filled = day.total === 0 ? 0 : Math.round((day.done / day.total) * 3);
  return (
    <span aria-hidden="true" className="flex gap-0.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`size-[5px] rounded-[1.5px] ${i < filled ? "bg-accent" : day.total > 0 ? "bg-ghost" : "bg-ghost opacity-40"}`}
        />
      ))}
    </span>
  );
}

const arrow = "flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-text";

export async function WeekStrip({ days, selected, today }: WeekStripProps) {
  const t = await getTranslations("today");
  const format = await getFormatter();
  const first = days[0]?.date ?? selected;
  const prev = parseDate(first).subtract({ days: 7 }).toString();
  const next = parseDate(first).add({ days: 7 }).toString();

  return (
    <nav aria-label={t("week")} className="flex items-center gap-1">
      <Link prefetch href={dayHref(prev)} aria-label={t("prevWeek")} className={arrow}>
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M12.5 4L6.5 10l6 6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      </Link>
      <ol className="grid min-w-0 grow grid-cols-7">
        {days.map((day) => {
          const date = parseDate(day.date);
          const js = new Date(Date.UTC(date.year, date.month - 1, date.day));
          const isSelected = day.date === selected;
          const isToday = day.date === today;
          const full = format.dateTime(js, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
          return (
            <li key={day.date}>
              <Link
                href={dayHref(day.date)}
                aria-current={isSelected ? "date" : undefined}
                aria-label={`${isToday ? `${t("todayPrefix")}, ` : ""}${t("dayLabel", { date: full, done: day.done, total: day.total })}`}
                className={`flex h-[68px] flex-col items-center justify-center gap-1 rounded-[14px] ${isSelected ? "bg-raised" : "hover:bg-raised/60"}`}
              >
                <span className={`text-[11px] font-medium uppercase ${isSelected || isToday ? "text-accent-text" : "text-faint"}`}>
                  {format.dateTime(js, { weekday: "narrow", timeZone: "UTC" })}
                </span>
                <span className={`text-[17px] ${isSelected ? "font-bold" : "font-semibold"}`}>{date.day}</span>
                <Dots day={day} />
              </Link>
            </li>
          );
        })}
      </ol>
      <Link prefetch href={dayHref(next)} aria-label={t("nextWeek")} className={arrow}>
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M7.5 4l6 6-6 6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      </Link>
    </nav>
  );
}
