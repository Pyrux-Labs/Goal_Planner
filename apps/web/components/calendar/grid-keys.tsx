"use client";

import type { KeyboardEvent, ReactNode } from "react";

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * Roving focus for the month grid: arrows move between days (cells carry
 * data-index), Home/End jump within the week row.
 */
export function GridKeys({ children, label }: { children: ReactNode; label: string }) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const current = (e.target as HTMLElement).closest<HTMLElement>("[data-index]");
    if (!current || e.altKey || e.metaKey || e.ctrlKey) return;
    const index = Number(current.dataset.index);
    let next: number | null = null;
    if (e.key in STEP) next = index + (STEP[e.key] ?? 0);
    else if (e.key === "Home") next = index - (index % 7);
    else if (e.key === "End") next = index - (index % 7) + 6;
    if (next === null) return;
    const target = e.currentTarget.querySelector<HTMLElement>(`[data-index="${String(next)}"]`);
    if (!target) return;
    e.preventDefault();
    current.tabIndex = -1;
    target.tabIndex = 0;
    target.focus();
  }

  return (
    <div role="grid" aria-label={label} onKeyDown={onKeyDown} className="flex flex-col gap-1.5">
      {children}
    </div>
  );
}
