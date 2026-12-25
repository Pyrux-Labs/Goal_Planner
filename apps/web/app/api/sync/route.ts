import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUserId } from "@/lib/supabase/server";

// Pages open since before checks had an owner send whatever is stored in the browser, with the owner written on each one.
const base = { idem: z.uuid(), itemId: z.uuid(), occurrence: z.iso.date(), userId: z.uuid().nullish() };
const body = z.object({
  /** Whose checks they are. Pages open since before this existed don't say. */
  userId: z.uuid().optional(),
  ops: z
    .array(
      z.object({ ...base, kind: z.literal("entry"), done: z.boolean() }),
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
  // A page left open by whoever used this browser before: their checks wait for them.
  if (parsed.data.userId && parsed.data.userId !== userId) return NextResponse.json({ error: "other_account" }, { status: 409 });

  const supabase = await createClient();
  const admin = createAdminClient();
  const applied: string[] = [];

  for (const op of parsed.data.ops) {
    if (op.userId && op.userId !== userId) continue; // Someone else's: not taken, so it stays there for them.
    if (admin) {
      const { data: seen, error: readError } = await admin.from("idempotency_keys").select("key").eq("user_id", userId).eq("key", op.idem).maybeSingle();
      if (readError) break; // transient, like below
      if (seen) {
        applied.push(op.idem);
        continue;
      }
    }
    const { error } = await supabase.rpc("set_entry", {
      p_item_id: op.itemId,
      p_occurrence: op.occurrence,
      p_status: op.done ? "done" : "undone",
    });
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
