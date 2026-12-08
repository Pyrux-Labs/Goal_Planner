import type { AgendaDay, AgendaItem } from "@gp/core";
import { CalendarClock, CheckSquare, MapPin } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { QuickAddButton } from "@/components/shell/quick-add-button";
import { GoalIcon } from "@/components/ui/goal-icon";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { EntryCheck } from "./entry-check";

const editHref = (item: AgendaItem): Route => `/items/${item.itemId}?occ=${item.occurrence}` as Route;

function duration(minutes: number): string | null {
  if (minutes === 0) return null;
  return minutes % 60 === 0 ? `${String(minutes / 60)} h` : `${String(minutes)} min`;
}

/** Habits of the day: the daily ritual, checked off one by one. */
export async function HabitsPanel({ day }: { day: AgendaDay }) {
  const t = await getTranslations("today");
  const done = day.habits.filter((h) => h.done).length;
  return (
    <Panel aria-labelledby="habits-heading">
      <PanelHeader
        id="habits-heading"
        title={t("habits")}
        action={
          day.habits.length > 0 ? (
            <span className="tabular text-sm font-bold text-muted">
              {done}/{day.habits.length}
            </span>
          ) : null
        }
      />
      {day.habits.length === 0 ? (
        <p className="text-sm text-muted">{t("noHabits")}</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {day.habits.map((h) => (
            <li key={h.key} className="flex min-h-13 items-center gap-3 rounded-control px-2 transition-colors hover:bg-raised/60">
              <EntryCheck itemId={h.itemId} occurrence={h.occurrence} title={h.title} done={h.done} />
              <Link
                href={editHref(h)}
                aria-label={t("edit", { title: h.title })}
                className={`min-w-0 grow truncate text-base font-semibold ${h.done ? "text-faint line-through decoration-2" : "text-text"}`}
              >
                {h.title}
              </Link>
              {h.time ? <span className="tabular text-xs font-semibold text-faint">{h.time}</span> : null}
              {h.goal ? <GoalIcon icon={h.goal.icon} color={h.goal.color} size="xs" /> : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Tasks and events in time order: all-day first, then a timeline. */
export async function AgendaPanel({ day, heading }: { day: AgendaDay; heading: string }) {
  const t = await getTranslations("today");
  const allDay = day.agenda.filter((a) => a.allDay);
  const timed = day.agenda.filter((a) => !a.allDay);
  // Habits keep their own count in their panel: here only tasks (events aren't checked off).
  const tasks = day.agenda.filter((a) => a.kind === "task");
  const tasksDone = tasks.filter((a) => a.done).length;

  return (
    <Panel aria-labelledby="day-heading" className="min-h-80">
      <PanelHeader
        id="day-heading"
        title={<span className="first-letter:uppercase">{heading}</span>}
        action={
          tasks.length > 0 ? <span className="text-sm font-semibold text-muted">{t("progress", { done: tasksDone, total: tasks.length })}</span> : null
        }
      />

      {day.agenda.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-control border border-dashed border-line px-5 py-8">
          <CalendarClock className="size-7 text-accent-text" strokeWidth={1.5} />
          <p className="font-display text-lg font-semibold">{t("emptyTitle")}</p>
          <p className="max-w-sm text-sm text-muted">{t("emptyBody")}</p>
          <QuickAddButton variant="secondary">{t("addSomething")}</QuickAddButton>
        </div>
      ) : null}

      {allDay.length > 0 ? (
        <ul className="mb-4 flex flex-wrap gap-2">
          {allDay.map((a) => (
            <li key={a.key} className="flex min-h-11 items-center gap-2 rounded-full border border-line bg-raised py-1 pr-1.5 pl-3">
              {a.goal ? <GoalIcon icon={a.goal.icon} color={a.goal.color} size="xs" /> : <CheckSquare className="size-4 text-faint" strokeWidth={1.75} />}
              <Link href={editHref(a)} className={`text-sm font-semibold ${a.done ? "text-faint line-through" : ""}`}>
                {a.title}
              </Link>
              {a.kind === "task" ? <EntryCheck itemId={a.itemId} occurrence={a.occurrence} title={a.title} done={a.done} /> : <span className="w-2" />}
            </li>
          ))}
        </ul>
      ) : null}

      {timed.length > 0 ? (
        <ol className="flex flex-col">
          {timed.map((a, index) => {
            const meta = [duration(a.durationMinutes), a.goal?.title].filter(Boolean);
            return (
              <li key={a.key} className="grid grid-cols-[2.75rem_0.75rem_minmax(0,1fr)_auto] items-stretch gap-x-2 sm:grid-cols-[3.25rem_1.5rem_minmax(0,1fr)_auto] sm:gap-x-3">
                <time className="tabular pt-3 text-right text-sm font-bold text-muted">{a.time}</time>
                {/* The day's thread: a dot per item on a vertical line. */}
                <span aria-hidden="true" className="relative flex justify-center">
                  <span className={`absolute inset-y-0 w-px bg-line ${index === 0 ? "top-5" : ""} ${index === timed.length - 1 ? "bottom-auto h-5" : ""}`} />
                  <span className={`relative mt-4 size-2.5 rounded-full ${a.done ? "bg-faint" : a.kind === "event" ? "bg-gold" : "bg-accent"}`} />
                </span>
                <Link href={editHref(a)} className="group my-1 flex min-w-0 items-start gap-2.5 rounded-control px-1.5 py-2.5 sm:gap-3 sm:px-2 transition-colors hover:bg-raised/70">
                  {a.goal ? <GoalIcon icon={a.goal.icon} color={a.goal.color} size="sm" /> : null}
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className={`line-clamp-2 text-base font-semibold sm:truncate ${a.done ? "text-faint line-through" : "text-text"}`}>{a.title}</span>
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-faint">
                      {a.endTime ? <span className="tabular whitespace-nowrap">{`${a.time ?? ""}–${a.endTime}`}</span> : null}
                      {meta.length > 0 ? <span className="truncate">{meta.join(" · ")}</span> : null}
                      {a.location ? (
                        <span className="flex min-w-0 items-center gap-1 truncate">
                          <MapPin className="size-3 shrink-0" strokeWidth={2} />
                          {a.location}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
                <span className="flex items-start pt-2">
                  {a.kind === "task" ? <EntryCheck itemId={a.itemId} occurrence={a.occurrence} title={a.title} done={a.done} /> : null}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </Panel>
  );
}
