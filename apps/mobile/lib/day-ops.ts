import { meetsTarget, type AgendaDay, type AgendaItem } from "@gp/core";
import type { QueueOp } from "./queue-core";

function applyOne(item: AgendaItem, op: QueueOp): AgendaItem {
  if (op.kind === "entry") return { ...item, status: op.done ? "done" : "undone", done: op.done };
  const done = op.value !== null && (item.dailyTarget === null || meetsTarget(op.value, item.dailyTarget, item.targetOp));
  return { ...item, value: op.value, status: op.value === null ? "undone" : item.status, done };
}

/** The day as the user sees it with local changes on top (optimistic or still queued). */
export function applyOps(day: AgendaDay, ops: readonly QueueOp[]): AgendaDay {
  if (ops.length === 0) return day;
  const byKey = new Map(ops.map((op) => [`${op.itemId}:${op.occurrence}`, op]));
  const patch = (item: AgendaItem) => {
    const op = byKey.get(item.key);
    return op ? applyOne(item, op) : item;
  };
  const habits = day.habits.map(patch);
  const agenda = day.agenda.map(patch);
  const countable = [...habits, ...agenda].filter((i) => i.kind !== "event");
  return { ...day, habits, agenda, done: countable.filter((i) => i.done).length, total: countable.length };
}
