import type { Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { AgendaDay, AgendaItem } from "@/lib/agenda-build";
import { goalBg } from "@/lib/goal-colors";
import { EntryCheck } from "./entry-check";
import { ValueEntry } from "./value-entry";

const editHref = (item: AgendaItem): Route =>
  `/items/${item.itemId}?occ=${item.occurrence}` as Route;

function GoalBar({ item }: { item: AgendaItem }) {
  return (
    <span
      aria-hidden="true"
      className={`my-1.5 w-[3px] self-stretch rounded-full ${goalBg(item.goal?.color)} ${item.done ? "opacity-40" : ""}`}
    />
  );
}

export async function DayCard({ day, heading }: { day: AgendaDay; heading: string }) {
  const t = await getTranslations("today");
  const empty = day.habits.length === 0 && day.agenda.length === 0;

  return (
    <article aria-labelledby="day-heading" className="flex flex-col gap-4 rounded-[22px] bg-surface px-[18px] py-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="day-heading" className="text-[22px] font-bold tracking-tight first-letter:uppercase">
          {heading}
        </h2>
        {day.total > 0 ? (
          <span className="text-[13px] text-muted">{t("progress", { done: day.done, total: day.total })}</span>
        ) : null}
      </div>

      {empty ? (
        <div className="flex flex-col gap-1 py-6 text-center">
          <p className="font-semibold">{t("emptyTitle")}</p>
          <p className="text-sm text-muted">{t("emptyBody")}</p>
        </div>
      ) : null}

      {day.habits.length > 0 ? (
        <section aria-label={t("habits")} className="flex flex-col gap-2">
          <ul className="flex flex-col gap-2">
            {day.habits.map((h) => (
              <li key={h.key} className="flex min-h-10 items-center gap-3">
                {h.measure === "check" ? (
                  <EntryCheck itemId={h.itemId} occurrence={h.occurrence} title={h.title} done={h.done} />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`size-[22px] shrink-0 rounded-[7px] ${h.done ? "bg-accent" : "border-[1.5px] border-ghost"}`}
                  />
                )}
                <Link
                  href={editHref(h)}
                  aria-label={t("edit", { title: h.title })}
                  className={`min-w-0 grow truncate text-[15px] font-semibold ${h.done ? "text-muted" : "text-text"}`}
                >
                  {h.title}
                </Link>
                {h.measure === "value" ? (
                  <ValueEntry itemId={h.itemId} occurrence={h.occurrence} title={h.title} value={h.value} unit={h.unit} />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {day.habits.length > 0 && day.agenda.length > 0 ? <div className="h-px bg-line" /> : null}

      {day.agenda.length > 0 ? (
        <section aria-label={t("agenda")}>
          <ul className="flex flex-col gap-1">
            {day.agenda.map((a) => {
              const meta = [
                a.location,
                a.allDay || a.durationMinutes === 0
                  ? null
                  : a.durationMinutes % 60 === 0
                    ? `${String(a.durationMinutes / 60)} h`
                    : `${String(a.durationMinutes)} min`,
                a.goal?.title,
              ].filter(Boolean);
              return (
                <li key={a.key} className="flex min-h-[52px] items-center gap-3">
                  <span className="w-10 shrink-0 font-mono text-xs text-faint">
                    {a.time ?? <span className="text-[10px] uppercase">{t("allDay")}</span>}
                  </span>
                  <GoalBar item={a} />
                  <Link href={editHref(a)} className="flex min-w-0 grow flex-col gap-0.5">
                    <span
                      className={`truncate text-[15px] font-semibold ${a.done ? "text-muted line-through" : "text-text"}`}
                    >
                      {a.title}
                    </span>
                    {meta.length > 0 ? <span className="truncate text-xs text-faint">{meta.join(" · ")}</span> : null}
                  </Link>
                  {a.kind === "task" ? (
                    <EntryCheck itemId={a.itemId} occurrence={a.occurrence} title={a.title} done={a.done} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
