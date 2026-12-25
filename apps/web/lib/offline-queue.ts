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
type Box = Pick<OfflineOp, "itemId" | "occurrence">;

const bareKey = (box: Box) => `${box.itemId}:${box.occurrence}`; // The one before ops had an owner.
const keyOf = (box: Box) => `${owner ?? ""}:${bareKey(box)}`;

async function put(op: NewOp, onlyOver: boolean): Promise<boolean> {
  const bare = bareKey(op);
  const target = keyOf(op);
  const tx = (await db()).transaction("ops", "readwrite");
  const older = (await tx.store.getKey(target)) ?? (await tx.store.getKey(bare));
  const write = !onlyOver || older !== undefined;
  if (write) {
    await tx.store.delete(bare);
    await tx.store.put({ ...op, idem: crypto.randomUUID(), userId: owner, target });
  }
  await tx.done;
  if (write) window.dispatchEvent(new Event(QUEUE_EVENT));
  return write;
}

export async function enqueue(op: NewOp): Promise<void> {
  await put(op, false);
}

/**
 * With network, a check goes straight to the server unless an older one of the same box is still here: sent later, it
 * would win. Then this one takes its place in the queue. Returns whether it did.
 */
export const replaceQueued = (op: NewOp): Promise<boolean> => put(op, true).catch(() => false);

/** Whether the last check of this box is still here. */
export const isQueued = async (box: Box): Promise<boolean> => {
  const key = await db().then((d) => d.getKey("ops", keyOf(box))).catch(() => undefined);
  return key !== undefined;
};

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

async function sendQueued(): Promise<number> {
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

let last: Promise<unknown> = Promise.resolve();

/**
 * Sends what the person on this page has queued; returns how many ops the server took. The rest stays. One send at a
 * time: what was queued during one goes out after it, never before.
 */
export function flush(): Promise<number> {
  const run = last.then(sendQueued, sendQueued);
  last = run;
  return run;
}

/** A server action that never reached the server (offline, DNS, captive portal…). */
export const isNetworkError = (error: unknown) => error instanceof TypeError;
