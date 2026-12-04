import { eachDay, type Temporal } from "./dates";
import { expandSeries, type SeriesException } from "./recurrence";
import { meetsTarget, type TargetOp } from "./streaks";

type ItemKind = "task" | "habit" | "event";
type EntryStatus = "done" | "undone" | "skipped";

// The generated types widen CHECK-constrained text columns to string.
const asKind = (k: string): ItemKind => (k === "habit" || k === "event" ? k : "task");
const asOp = (op: string): TargetOp => (op === "lte" ? "lte" : "gte");
const asStatus = (s: string): EntryStatus => (s === "done" || s === "skipped" ? s : "undone");

/** One occurrence as the day view shows it, already in the viewer's zone. */
export interface AgendaItem {
  key: string;
  itemId: string;
  /** Original local date of the occurrence (entries and exceptions key). */
  occurrence: string;
  kind: ItemKind;
  title: string;
  location: string | null;
  allDay: boolean;
  /** "HH:mm" in the viewer's zone, null when all day. */
  time: string | null;
  endTime: string | null;
  durationMinutes: number;
  recurring: boolean;
  goal: { id: string; title: string; color: string | null } | null;
  measure: "check" | "value";
  unit: string | null;
  dailyTarget: number | null;
  targetOp: TargetOp;
  status: EntryStatus | null;
  value: number | null;
  done: boolean;
}

export interface AgendaDay {
  date: string;
  habits: AgendaItem[];
  agenda: AgendaItem[];
  done: number;
  total: number;
}

// Row shapes as PostgREST returns them (structural, so @gp/core stays free of @gp/db;
// the generated ItemRow etc. satisfy them).
export interface AgendaItemRow {
  id: string;
  kind: string;
  title: string;
  location: string | null;
  all_day: boolean;
  dtstart: string;
  tzid: string;
  duration_minutes: number;
  rrule: string | null;
  goal_id: string | null;
  measure: string;
  unit: string | null;
  daily_target: number | null;
  target_op: string;
}

export interface AgendaExceptionRow {
  item_id: string;
  occurrence_date: string;
  cancelled: boolean;
  dtstart: string | null;
  duration_minutes: number | null;
  title: string | null;
  notes: string | null;
  location: string | null;
}

export interface AgendaEntryRow {
  item_id: string;
  occurrence_date: string;
  status: string;
  value: number | null;
}

export interface AgendaGoalRow {
  id: string;
  title: string;
  color: string | null;
}

export interface AgendaInput {
  items: readonly AgendaItemRow[];
  exceptions: readonly AgendaExceptionRow[];
  entries: readonly AgendaEntryRow[];
  goals: readonly AgendaGoalRow[];
  from: Temporal.PlainDate;
  to: Temporal.PlainDate;
  timeZone: string;
}

const hhmm = (t: Temporal.PlainTime) => t.toString().slice(0, 5);

function isDone(item: AgendaItemRow, status: EntryStatus | null, value: number | null): boolean {
  if (item.measure === "value") {
    if (value === null) return false;
    return item.daily_target === null ? true : meetsTarget(value, item.daily_target, asOp(item.target_op));
  }
  return status === "done";
}

/** Expands series into per-day lists (habits apart, the rest by time). */
export function buildAgenda({ items, exceptions, entries, goals, from, to, timeZone }: AgendaInput): AgendaDay[] {
  const days = new Map<string, AgendaItem[]>(eachDay(from, to).map((d) => [d.toString(), []]));
  const goalById = new Map(goals.map((g) => [g.id, g]));
  const entryByKey = new Map(entries.map((e) => [`${e.item_id}:${e.occurrence_date}`, e]));
  const exceptionsByItem = new Map<string, SeriesException[]>();
  for (const e of exceptions) {
    const list = exceptionsByItem.get(e.item_id) ?? [];
    list.push({
      occurrenceDate: e.occurrence_date,
      cancelled: e.cancelled,
      dtstart: e.dtstart,
      durationMinutes: e.duration_minutes,
      title: e.title,
      notes: e.notes,
      location: e.location,
    });
    exceptionsByItem.set(e.item_id, list);
  }

  for (const item of items) {
    const occurrences = expandSeries(
      {
        id: item.id,
        allDay: item.all_day,
        dtstart: item.dtstart,
        tzid: item.tzid,
        durationMinutes: item.duration_minutes,
        rrule: item.rrule,
      },
      { from, to, timeZone },
      exceptionsByItem.get(item.id) ?? [],
    );
    const goal = item.goal_id ? (goalById.get(item.goal_id) ?? null) : null;

    for (const occ of occurrences) {
      const occurrence = occ.occurrenceDate.toString();
      const key = `${item.id}:${occurrence}`;
      const entry = entryByKey.get(key);
      const status = entry ? asStatus(entry.status) : null;
      const value = entry?.value ?? null;
      const start = occ.start.withTimeZone(timeZone);
      const end = occ.end.withTimeZone(timeZone);
      const base: AgendaItem = {
        key,
        itemId: item.id,
        occurrence,
        kind: asKind(item.kind),
        title: occ.override?.title ?? item.title,
        location: occ.override?.location ?? item.location,
        allDay: occ.allDay,
        time: occ.allDay ? null : hhmm(start.toPlainTime()),
        endTime: occ.allDay ? null : hhmm(end.toPlainTime()),
        durationMinutes: Math.round(occ.start.until(occ.end).total("minutes")),
        recurring: item.rrule !== null,
        goal: goal ? { id: goal.id, title: goal.title, color: goal.color } : null,
        measure: item.measure === "value" ? "value" : "check",
        unit: item.unit,
        dailyTarget: item.daily_target,
        targetOp: asOp(item.target_op),
        status,
        value,
        done: isDone(item, status, value),
      };
      const covered = occ.allDay ? eachDay(occ.firstDay, occ.lastDay) : [start.toPlainDate()];
      for (const day of covered) days.get(day.toString())?.push(base);
    }
  }

  return [...days.entries()].map(([date, list]) => {
    const habits = list.filter((i) => i.kind === "habit").sort((a, b) => a.title.localeCompare(b.title));
    const agenda = list
      .filter((i) => i.kind !== "habit")
      .sort((a, b) => {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title);
      });
    const countable = list.filter((i) => i.kind !== "event");
    return { date, habits, agenda, done: countable.filter((i) => i.done).length, total: countable.length };
  });
}
