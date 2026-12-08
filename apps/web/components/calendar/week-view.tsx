"use client";

import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useOptimistic, useRef, useState, useTransition, type DragEvent, type KeyboardEvent } from "react";
import { EntryCheck } from "@/components/today/entry-check";
import { DIALOG, DIALOG_PANEL } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import type { AgendaDay, AgendaItem } from "@gp/core";
import { layoutDay, SLOTS } from "@/lib/calendar-layout";
import { goalBg } from "@/lib/goal-colors";
import { moveOccurrence, type MoveInput } from "@/lib/item-actions";

export interface WeekHeader {
  date: string;
  weekday: string;
  day: number;
  label: string;
}

interface WeekViewProps {
  days: readonly AgendaDay[];
  headers: readonly WeekHeader[];
  today: string;
  /** Minutes since midnight in the viewer's zone, for the "now" line. */
  nowMinutes: number;
}

type Move = Omit<MoveInput, "scope">;
const ROW_PX = 12;
const pad = (n: number) => String(n).padStart(2, "0");
const toTime = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const toMinutes = (hhmm: string | null) => {
  const [h, m] = (hhmm ?? "00:00").split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Lanes split a 12-column day: 1 → 12, 2 → 6, 3 → 4, 4 → 3. */
const COL_SPAN: Record<number, string> = { 1: "col-span-12", 2: "col-span-6", 3: "col-span-4", 4: "col-span-3" };
const colStart = (lane: number, lanes: number) => `col-start-${String(lane * (12 / lanes) + 1)}`;

function applyMoves(days: readonly AgendaDay[], moves: ReadonlyMap<string, Move>): AgendaDay[] {
  if (moves.size === 0) return [...days];
  const moved: AgendaItem[] = [];
  const kept = days.map((d) => ({
    ...d,
    agenda: d.agenda.filter((a) => {
      const m = moves.get(a.key);
      if (m) {
        const time = m.time ?? a.time;
        const endTime = time === null ? null : toTime((toMinutes(time) + a.durationMinutes) % (24 * 60));
        moved.push({ ...a, time, endTime });
      }
      return !m;
    }),
  }));
  for (const item of moved) {
    const target = moves.get(item.key)?.date;
    kept.find((d) => d.date === target)?.agenda.push(item);
  }
  return kept;
}

export function WeekView({ days, headers, today, nowMinutes }: WeekViewProps) {
  const t = useTranslations("calendar");
  const ti = useTranslations("items");
  const [moves, addMove] = useOptimistic(new Map<string, Move>(), (state, move: Move & { key: string }) =>
    new Map(state).set(move.key, move),
  );
  const [, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const [pending, setPending] = useState<(Move & { key: string }) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrolled = useRef(false);
  const shown = applyMoves(days, moves);
  const byKey = new Map(days.flatMap((d) => d.agenda.map((a) => [a.key, a] as const)));

  function commit(move: Move & { key: string }, scope: MoveInput["scope"]) {
    startTransition(async () => {
      addMove(move);
      const result = await moveOccurrence({
        itemId: move.itemId,
        occurrence: move.occurrence,
        date: move.date,
        ...(move.time === undefined ? {} : { time: move.time }),
        scope,
      });
      if (!result.ok) setToast(t("moveFailed"));
    });
  }

  function request(move: Move & { key: string }) {
    const item = byKey.get(move.key);
    if (!item) return;
    if (item.recurring) {
      setPending(move);
      dialogRef.current?.showModal();
    } else {
      commit(move, "all");
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>, date: string) {
    e.preventDefault();
    const [key, grab] = e.dataTransfer.getData("text/plain").split("|");
    if (!key) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const slot = Math.floor((e.clientY - rect.top - Number(grab ?? 0)) / ROW_PX);
    const minutes = Math.min(SLOTS - 1, Math.max(0, slot)) * 15;
    const item = byKey.get(key);
    if (!item) return;
    request({ key, itemId: item.itemId, occurrence: item.occurrence, date, time: toTime(minutes) });
  }

  function onBlockKey(e: KeyboardEvent<HTMLDivElement>, item: AgendaItem, date: string) {
    if (!e.altKey) return;
    const minutes = toMinutes(item.time);
    let next: Move | null = null;
    const base = { itemId: item.itemId, occurrence: item.occurrence };
    if (e.key === "ArrowUp") next = { ...base, date, time: toTime(Math.max(0, minutes - 15)) };
    if (e.key === "ArrowDown") next = { ...base, date, time: toTime(Math.min(SLOTS * 15 - 15, minutes + 15)) };
    if (e.key === "ArrowLeft") next = { ...base, date: addDays(date, -1), time: toTime(minutes) };
    if (e.key === "ArrowRight") next = { ...base, date: addDays(date, 1), time: toTime(minutes) };
    if (!next) return;
    e.preventDefault();
    request({ ...next, key: item.key });
  }

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-panel border border-line bg-surface/90">
      <p className="sr-only">{t("moveHint")}</p>
      {/* Day headers */}
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-line">
        <span />
        {headers.map((h) => (
          <Link
            key={h.date}
            href={`/?d=${h.date}` as Route}
            aria-label={h.label}
            data-date={h.date}
            aria-current={h.date === today ? "date" : undefined}
            // Phones stack the weekday over the number; wider screens put them side by side.
            className="flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 border-l border-line px-1 hover:bg-raised sm:flex-row sm:justify-start sm:gap-2 sm:px-3"
          >
            <span className="max-w-full truncate text-[11px] font-bold text-faint first-letter:uppercase sm:text-xs">{h.weekday}</span>
            <span
              className={`tabular font-display text-sm font-semibold sm:text-base ${
                h.date === today ? "flex h-6 min-w-6 items-center justify-center rounded-full bg-ember px-1 text-on-accent sm:h-7 sm:min-w-7" : ""
              }`}
            >
              {h.day}
            </span>
          </Link>
        ))}
      </div>

      {/* Habits and all-day row */}
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-line">
        <span className="px-2 pt-3 text-[11px] font-semibold text-faint">{t("habits")}</span>
        {shown.map((d) => (
          <div key={d.date} className="flex min-h-11 min-w-0 flex-col justify-center gap-1 border-l border-line px-2 py-1.5">
            {d.habits.length > 0 ? (
              <span className="flex items-center gap-1.5">
                {d.habits.slice(0, 5).map((h) => (
                  <span
                    key={h.key}
                    title={h.title}
                    className={`size-3.5 rounded-sm ${h.done ? "bg-accent" : "border-2 border-ghost"}`}
                  >
                    <span className="sr-only">{`${h.title}: ${h.done ? "✓" : "—"}`}</span>
                  </span>
                ))}
              </span>
            ) : null}
            {d.agenda
              .filter((a) => a.allDay)
              .map((a) => (
                <Link
                  key={a.key}
                  href={`/items/${a.itemId}?occ=${a.occurrence}` as Route}
                  className="truncate rounded-md border border-line bg-raised px-1.5 py-0.5 text-[11px] font-semibold"
                >
                  {a.title}
                </Link>
              ))}
          </div>
        ))}
      </div>

      {/* Time grid */}
      <div
        ref={(el) => {
          if (el && !scrolled.current) {
            scrolled.current = true;
            el.scrollTop = 8 * 4 * ROW_PX;
          }
        }}
        // Focusable so keyboard users can scroll the hours (axe: scrollable-region-focusable).
        role="region"
        aria-label={t("timeGrid")}
        tabIndex={0}
        className="max-h-[calc(100dvh-16rem)] overflow-y-auto focus-visible:outline-2 focus-visible:outline-accent"
      >
        <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          <div aria-label={t("hours")} className="grid grid-rows-[repeat(96,12px)]">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className={`tabular row-span-4 pr-2 text-right text-[11px] font-semibold text-faint ${h === 0 ? "invisible" : "-translate-y-2"}`}>
                {`${pad(h)}:00`}
              </span>
            ))}
          </div>
          {shown.map((d) => {
            const placed = layoutDay(d.agenda);
            const isToday = d.date === today;
            return (
              <div
                key={d.date}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  onDrop(e, d.date);
                }}
                className={`relative grid grid-cols-12 grid-rows-[repeat(96,12px)] border-l border-line bg-[repeating-linear-gradient(to_bottom,var(--color-line)_0,var(--color-line)_1px,transparent_1px,transparent_48px)] ${
                  isToday ? "bg-accent/5" : ""
                }`}
              >
                {placed.map(({ item, row, span, lane, lanes }) => (
                  <div
                    key={item.key}
                    draggable
                    tabIndex={0}
                    aria-label={`${item.title}, ${item.time ?? ""}${item.endTime ? `–${item.endTime}` : ""}`}
                    onDragStart={(e) => {
                      const grab = e.clientY - e.currentTarget.getBoundingClientRect().top;
                      e.dataTransfer.setData("text/plain", `${item.key}|${String(Math.round(grab))}`);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onKeyDown={(e) => {
                      onBlockKey(e, item, d.date);
                    }}
                    className={`relative z-1 m-0.5 flex min-w-0 cursor-grab flex-col gap-0.5 overflow-hidden rounded-lg px-2 py-1 active:cursor-grabbing ${colStart(lane, lanes)} ${COL_SPAN[lanes] ?? "col-span-12"} row-start-${String(row)} row-span-${String(span)} ${item.done ? "opacity-70" : ""}`}
                  >
                    <span aria-hidden="true" className={`absolute inset-0 -z-1 opacity-20 ${goalBg(item.goal?.color)}`} />
                    <span className="flex min-w-0 items-center gap-1.5">
                      {item.kind === "task" ? (
                        <span className="scale-75">
                          <EntryCheck itemId={item.itemId} occurrence={item.occurrence} title={item.title} done={item.done} />
                        </span>
                      ) : null}
                      <Link
                        href={`/items/${item.itemId}?occ=${item.occurrence}` as Route}
                        draggable={false}
                        className={`truncate text-xs font-semibold ${item.done ? "line-through" : ""}`}
                      >
                        {item.title}
                      </Link>
                    </span>
                    <span className="tabular text-[11px] font-semibold text-muted">
                      {item.time}
                      {item.endTime ? `–${item.endTime}` : ""}
                    </span>
                    {item.location ? <span className="truncate text-[11px] text-faint">{item.location}</span> : null}
                  </div>
                ))}
                {isToday ? (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none col-span-12 col-start-1 row-span-1 border-t-2 border-accent row-start-${String(Math.floor(nowMinutes / 15) + 1)}`}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="move-scope-title"
        onClose={() => {
          setPending(null);
        }}
        className={`${DIALOG} sm:max-w-sm`}
      >
        <div className={DIALOG_PANEL}>
        <h2 id="move-scope-title" className="font-display text-lg font-semibold">
          {t("moveScope")}
        </h2>
        <div className="flex flex-col gap-2">
          {(["this", "following", "all"] as const).map((scope) => (
            <button
              key={scope}
              type="button"
              onClick={() => {
                if (pending) commit(pending, scope);
                dialogRef.current?.close();
              }}
              className="h-12 rounded-control border border-line bg-raised px-4 text-left text-sm font-semibold transition-colors hover:border-ghost hover:bg-overlay"
            >
              {ti(`scope_${scope}`)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="h-11 rounded-control px-3 text-sm font-semibold text-muted hover:text-text"
          >
            {t("cancel")}
          </button>
        </div>
        </div>
      </dialog>
      <Toast
        message={toast}
        onClose={() => {
          setToast(null);
        }}
      />
    </div>
  );
}
