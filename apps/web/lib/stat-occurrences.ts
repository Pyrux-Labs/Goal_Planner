import type { StatOccurrence } from "@gp/core";
import type { AgendaDay } from "@/lib/agenda-build";

/** Agenda days → occurrences for `periodStats` (multi-day all-day items count once, on their first day). */
export function toOccurrences(days: readonly AgendaDay[], filter?: (goalId: string | null) => boolean): StatOccurrence[] {
  const seen = new Set<string>();
  const out: StatOccurrence[] = [];
  for (const day of days) {
    for (const item of [...day.habits, ...day.agenda]) {
      if (seen.has(item.key) || (filter && !filter(item.goal?.id ?? null))) continue;
      seen.add(item.key);
      out.push({ itemId: item.itemId, title: item.title, kind: item.kind, date: day.date, done: item.done, value: item.value });
    }
  }
  return out;
}
