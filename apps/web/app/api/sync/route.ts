import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUserId } from "@/lib/supabase/server";

const base = { idem: z.uuid(), itemId: z.uuid(), occurrence: z.iso.date() };
const body = z.object({
  ops: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ ...base, kind: z.literal("entry"), done: z.boolean() }),
        z.object({ ...base, kind: z.literal("value"), value: z.number().min(-1e9).max(1e9).nullable() }),
      ]),
    )
    .max(200),
});

// Codes that will never succeed on retry: drop the op instead of blocking the queue.
const PERMANENT = new Set(["P0002", "22023", "42501", "23503"]);

/** Replays the offline queue. Each op runs once per idempotency key. */
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const supabase = await createClient();
  const admin = createAdminClient();
  const applied: string[] = [];

  for (const op of parsed.data.ops) {
    if (admin) {
      const { data: seen } = await admin.from("idempotency_keys").select("key").eq("user_id", userId).eq("key", op.idem).maybeSingle();
      if (seen) {
        applied.push(op.idem);
        continue;
      }
    }
    const { error } =
      op.kind === "entry"
        ? await supabase.rpc("set_entry", { p_item_id: op.itemId, p_occurrence: op.occurrence, p_status: op.done ? "done" : "undone" })
        : op.value === null
          ? await supabase.rpc("set_entry", { p_item_id: op.itemId, p_occurrence: op.occurrence, p_status: "undone" })
          : await supabase.rpc("log_value", { p_item_id: op.itemId, p_occurrence: op.occurrence, p_value: op.value });
    if (error && !PERMANENT.has(error.code)) break; // transient: keep this and the rest for later
    applied.push(op.idem);
    if (admin) {
      await admin.from("idempotency_keys").insert({
        user_id: userId,
        key: op.idem,
        request_hash: createHash("sha256").update(JSON.stringify(op)).digest("hex"),
        response: { ok: !error },
      });
    }
  }
  return NextResponse.json({ applied });
}
