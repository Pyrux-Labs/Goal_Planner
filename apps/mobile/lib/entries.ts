import AsyncStorage from "@react-native-async-storage/async-storage";
import { drop, isNetworkError, ordered, put, settle, targetOf, type Queue, type QueueOp } from "./queue-core";
import { supabase } from "./supabase";

const KEY = "gp-offline-queue";

async function read(): Promise<Queue> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as Queue) : {};
}

const write = (queue: Queue) => AsyncStorage.setItem(KEY, JSON.stringify(queue));

async function send(op: QueueOp): Promise<void> {
  const base = { p_item_id: op.itemId, p_occurrence: op.occurrence };
  const { error } =
    op.kind === "entry"
      ? await supabase.rpc("set_entry", { ...base, p_status: op.done ? "done" : "undone" })
      : op.value === null
        ? await supabase.rpc("set_entry", { ...base, p_status: "undone" })
        : await supabase.rpc("log_value", { ...base, p_value: op.value });
  if (error) throw new Error(error.message);
}

export type SaveResult = "saved" | "queued" | "failed";

/** Saves a check or value; without network it is queued and replayed by flush(). */
export async function save(op: QueueOp): Promise<SaveResult> {
  try {
    await send(op);
    // An older queued op for the same occurrence must not overwrite this one later.
    const queue = await read();
    if (queue[targetOf(op)]) await write(drop(queue, targetOf(op)));
    return "saved";
  } catch (error) {
    if (!isNetworkError(error)) return "failed";
    await write(put(await read(), op));
    return "queued";
  }
}

/** What is still waiting to be sent, in replay order. */
export async function pending(): Promise<QueueOp[]> {
  return ordered(await read());
}

/** Replays the queue; returns how many ops are still pending. */
export async function flush(): Promise<number> {
  const queue = await read();
  const sent: QueueOp[] = [];
  for (const op of ordered(queue)) {
    try {
      await send(op);
      sent.push(op);
    } catch (error) {
      if (isNetworkError(error)) break;
      sent.push(op); // the server refused it (item deleted…): don't retry forever
    }
  }
  const left = settle(await read(), sent);
  await write(left);
  return Object.keys(left).length;
}
