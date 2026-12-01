import type { Temporal } from "@gp/core";
import type { Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { AgendaDay } from "@/lib/agenda-build";
import { goalBg } from "@/lib/goal-colors";
import { GridKeys } from "./grid-keys";

interface MonthViewProps {
  weeks: Temporal.PlainDate[][];
  days: ReadonlyMap<string, AgendaDay>;
  month: number;
  today: string;
  selected: string;
  label: string;
}

const utc = (d: Temporal.PlainDate) => new Date(Date.UTC(d.year, d.month - 1, d.day));

export async function MonthView({ weeks, days, month, today, selected, label }: MonthViewProps) {
  const t = await getTranslations("calendar");
  const format = await getFormatter();
  const header = weeks[0] ?? [];

  return (
    <GridKeys label={label}>
      <div role="row" className="grid grid-cols-7 gap-1.5">
        {header.map((d) => (
          <span key={d.toString()} role="columnheader" className="px-2 pt-1 text-xs text-muted">
            <span aria-hidden="true" className="sm:hidden">
              {format.dateTime(utc(d), { weekday: "narrow", timeZone: "UTC" })}
            </span>
            <span className="max-sm:sr-only">{format.dateTime(utc(d), { weekday: "short", timeZone: "UTC" })}</span>
          </span>
        ))}
      </div>
      {weeks.map((week, w) => (
        <div key={week[0]?.toString()} role="row" className="grid grid-cols-7 gap-1.5">
          {week.map((d, i) => {
            const key = d.toString();
            const day = days.get(key);
            const items = day?.agenda ?? [];
            const habits = day?.habits ?? [];
            const inMonth = d.month === month;
            const isToday = key === today;
            const full = format.dateTime(utc(d), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
            return (
              <div key={key} role="gridcell" aria-selected={key === selected} className="min-w-0">
                <Link
                  href={`/?d=${key}` as Route}
                  data-index={w * 7 + i}
                  data-date={key}
                  tabIndex={key === selected ? 0 : -1}
                  aria-label={`${full}, ${t("dayItems", { count: items.length + habits.length })}`}
                  aria-current={isToday ? "date" : undefined}
                  className={`flex h-16 flex-col gap-1 overflow-hidden rounded-xl px-1.5 py-1.5 sm:h-32 sm:px-2.5 sm:py-2 ${
                    isToday
                      ? "bg-raised ring-[1.5px] ring-accent ring-inset"
                      : inMonth
                        ? "bg-surface hover:bg-raised"
                        : "ring-1 ring-line ring-inset hover:bg-surface"
                  }`}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[13px] font-semibold ${
                        isToday
                          ? "flex h-6 min-w-6 items-center justify-center rounded-[7px] bg-accent px-1 font-bold text-on-accent"
                          : inMonth
                            ? "text-text"
                            : "text-faint"
                      }`}
                    >
                      {d.day}
                    </span>
                    {habits.length > 0 ? (
                      <span aria-hidden="true" className="flex gap-[3px]">
                        {habits.slice(0, 3).map((h) => (
                          <span
                            key={h.key}
                            className={`size-[7px] rounded-[2px] ${h.done ? "bg-accent" : "border border-ghost"}`}
                          />
                        ))}
                      </span>
                    ) : null}
                  </span>
                  {/* Phones: dots only. */}
                  <span aria-hidden="true" className="flex flex-wrap gap-0.5 sm:hidden">
                    {items.slice(0, 4).map((a) => (
                      <span key={a.key} className={`size-1.5 rounded-full ${goalBg(a.goal?.color)} ${a.done ? "opacity-40" : ""}`} />
                    ))}
                  </span>
                  <span aria-hidden="true" className="hidden min-w-0 flex-col gap-[5px] sm:flex">
                    {items.slice(0, 3).map((a) => (
                      <span key={a.key} className="flex min-w-0 items-center gap-1.5 text-xs">
                        <span className={`size-1.5 shrink-0 rounded-full ${goalBg(a.goal?.color)}`} />
                        {a.time ? <span className="font-mono text-[11px] text-faint">{a.time}</span> : null}
                        <span className={`truncate ${a.done ? "text-muted line-through" : "text-text"}`}>{a.title}</span>
                      </span>
                    ))}
                    {items.length > 3 ? <span className="text-[11px] text-muted">{t("more", { count: items.length - 3 })}</span> : null}
                  </span>
                </Link>
              </div>
            );
          })}
        </div>
      ))}
    </GridKeys>
  );
}
