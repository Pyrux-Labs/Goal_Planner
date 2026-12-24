import { openDB, type DBSchema } from "idb";

/**
 * Checks made without network, kept in this browser until the server takes them. One op per person
 * and occurrence (the last state wins), each with an idempotency key so a replay after a crash can't
 * overwrite a newer change made online.
 */
type OfflineOp = { idem: string; itemId: string; occurrence: string; kind: "entry"; done: boolean };

/** `userId` is who made it. Ops queued before they had one belong to whoever is signed in. */
type StoredOp = OfflineOp & { target: string; userId?: string | null };

interface QueueDb extends DBSchema {
  ops: { key: string; value: StoredOp };
}

const db = () =>
  openDB<QueueDb>("gp-offline", 1, {
    upgrade(d) {
      d.createObjectStore("ops", { keyPath: "target" });
    },
  });

export const QUEUE_EVENT = "gp:queue";

/** The most /api/sync takes in one request. */
const BATCH = 200;

let owner: string | null = null;

/** Whose checks this page queues and sends: other people may use this browser before and after. */
export function setQueueOwner(userId: string): void {
  owner = userId;
}

type NewOp = Omit<OfflineOp, "idem">;

export async function enqueue(op: NewOp): Promise<void> {
  const d = await db();
  const target = `${op.itemId}:${op.occurrence}`;
  const tx = d.transaction("ops", "readwrite");
  // The same check queued before ops had an owner: this one is newer.
  await tx.store.delete(target);
  await tx.store.put({ ...op, idem: crypto.randomUUID(), userId: owner, target: `${owner ?? ""}:${target}` });
  await tx.done;
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

/** The idempotency keys of the ops the server took. */
async function send(userId: string, ops: readonly StoredOp[]): Promise<Set<string>> {
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      userId,
      ops: ops.map(({ idem, itemId, occurrence, kind, done }) => ({ idem, itemId, occurrence, kind, done })),
    }),
  });
  if (!response.ok) return new Set();
  const { applied } = (await response.json()) as { applied: string[] };
  return new Set(applied);
}

/** Sends what the person on this page has queued; returns how many ops the server took. The rest stays. */
export async function flush(): Promise<number> {
  const me = owner;
  if (!me) return 0;
  const d = await db();
  const stored = await d.getAll("ops");
  // Queues written before measurable habits were removed may still hold value ops.
  const ops = stored.filter((op) => op.kind === "entry" && (op.userId ?? me) === me);
  for (const op of stored) if (op.kind !== "entry") await d.delete("ops", op.target);
  let taken = 0;
  for (let i = 0; i < ops.length; i += BATCH) {
    const batch = ops.slice(i, i + BATCH);
    const done = await send(me, batch);
    const tx = d.transaction("ops", "readwrite");
    // Delete only what was sent: an op re-queued meanwhile has a new idem.
    for (const op of batch) {
      const current = await tx.store.get(op.target);
      if (current && done.has(current.idem)) await tx.store.delete(op.target);
    }
    await tx.done;
    taken += done.size;
    if (done.size < batch.length) break;
  }
  return taken;
}

/** A server action that never reached the server (offline, DNS, captive portal…). */
export const isNetworkError = (error: unknown) => error instanceof TypeError;
