import { openDB, type DBSchema } from "idb";

/**
 * Checks made without network. One op per occurrence (the last
 * state wins), each with an idempotency key so a replay after a crash can't
 * overwrite a newer change made online.
 */
type OfflineOp = { idem: string; itemId: string; occurrence: string; kind: "entry"; done: boolean };

interface QueueDb extends DBSchema {
  ops: { key: string; value: OfflineOp & { target: string } };
}

const db = () =>
  openDB<QueueDb>("gp-offline", 1, {
    upgrade(d) {
      d.createObjectStore("ops", { keyPath: "target" });
    },
  });

export const QUEUE_EVENT = "gp:queue";

type NewOp = Omit<OfflineOp, "idem">;

export async function enqueue(op: NewOp): Promise<void> {
  const d = await db();
  await d.put("ops", { ...op, idem: crypto.randomUUID(), target: `${op.itemId}:${op.occurrence}` });
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

/** Sends everything queued; returns how many ops the server took. */
export async function flush(): Promise<number> {
  const d = await db();
  const stored = await d.getAll("ops");
  // Queues written before measurable habits were removed may still hold value ops.
  const ops = stored.filter((op) => op.kind === "entry");
  for (const op of stored) if (op.kind !== "entry") await d.delete("ops", op.target);
  if (ops.length === 0) return 0;
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    // `target` is only the local store key.
    body: JSON.stringify({ ops }, (key, value: unknown) => (key === "target" ? undefined : value)),
  });
  if (!response.ok) return 0;
  const { applied } = (await response.json()) as { applied: string[] };
  const done = new Set(applied);
  const tx = d.transaction("ops", "readwrite");
  // Delete only what was sent: an op re-queued meanwhile has a new idem.
  for (const op of ops) {
    const current = await tx.store.get(op.target);
    if (current && done.has(current.idem)) await tx.store.delete(op.target);
  }
  await tx.done;
  return done.size;
}

/** Pending checks have no name on them: the next person here would send them as their own. */
export async function clearQueue(): Promise<void> {
  await (await db()).clear("ops");
}

/** A server action that never reached the server (offline, DNS, captive portal…). */
export const isNetworkError = (error: unknown) => error instanceof TypeError;
