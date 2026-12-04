/**
 * Offline queue for checks and values, the same model as the web
 * (apps/web/lib/offline-queue.ts): one op per occurrence, the last state wins.
 * Pure so it can be tested without React Native.
 */
export type QueueOp =
  | { itemId: string; occurrence: string; kind: "entry"; done: boolean }
  | { itemId: string; occurrence: string; kind: "value"; value: number | null };

export type Queue = Record<string, QueueOp>;

export const targetOf = (op: Pick<QueueOp, "itemId" | "occurrence">) => `${op.itemId}:${op.occurrence}`;

export function put(queue: Queue, op: QueueOp): Queue {
  return { ...queue, [targetOf(op)]: op };
}

export function drop(queue: Queue, target: string): Queue {
  return Object.fromEntries(Object.entries(queue).filter(([key]) => key !== target));
}

/** Ops in a stable order (by occurrence, then item) for replay. */
export function ordered(queue: Queue): QueueOp[] {
  return Object.values(queue).sort((a, b) => a.occurrence.localeCompare(b.occurrence) || a.itemId.localeCompare(b.itemId));
}

/** Removes what was sent unless it changed meanwhile (a newer op for the same target). */
export function settle(current: Queue, sent: readonly QueueOp[]): Queue {
  let next = current;
  for (const op of sent) {
    const now = current[targetOf(op)];
    if (now && JSON.stringify(now) === JSON.stringify(op)) next = drop(next, targetOf(op));
  }
  return next;
}

/** Network failures (fetch rejects with TypeError) are queued; server errors are not. */
export const isNetworkError = (error: unknown) => error instanceof TypeError || (error instanceof Error && /network request failed|failed to fetch|fetch failed/i.test(error.message));
