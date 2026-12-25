"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { hashFeedToken } from "@/lib/feed-token";
import { sendPush } from "@/lib/push";
import { isPushEndpoint } from "@/lib/push-hosts";
import { createClient, getUserId } from "@/lib/supabase/server";

const subscription = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

type Result = { ok: true } | { ok: false; error: string };

export async function savePushSubscription(input: unknown): Promise<Result> {
  const parsed = subscription.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (!(await getUserId())) return { ok: false, error: "unauthenticated" };
  const supabase = await createClient();
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  // One row per browser: it takes the place of whoever used it before.
  const { error } = await supabase.rpc("save_web_push", {
    p_endpoint: parsed.data.endpoint,
    p_keys: parsed.data.keys,
    ...(userAgent ? { p_user_agent: userAgent } : {}),
  });
  return error ? { ok: false, error: "failed" } : { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint.slice(0, 1000));
  return error ? { ok: false, error: "failed" } : { ok: true };
}

/** Whether this browser's subscription is the signed-in user's: someone else may have used it before. Null: no telling. */
export async function hasPushSubscription(endpoint: string): Promise<boolean | null> {
  if (!(await getUserId())) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("push_subscriptions").select("id").eq("endpoint", endpoint.slice(0, 1000)).maybeSingle();
  return error ? null : data !== null;
}

/** Sends a sample notification to every device of the signed-in user. */
export async function sendTestPush(): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("push_subscriptions").select("id, kind, endpoint, keys");
  if (error || data.length === 0) return { ok: false, error: "no_devices" };
  const t = await getTranslations("reminders");
  const results = await Promise.all(
    data.map((sub) => sendPush(sub, { title: t("testTitle"), body: t("test"), tag: "test", url: "/settings" })),
  );
  const gone = data.filter((_, i) => results[i] === "gone").map((s) => s.id);
  if (gone.length > 0) await supabase.from("push_subscriptions").delete().in("id", gone);
  return results.includes("sent") ? { ok: true } : { ok: false, error: "failed" };
}

/** Creates (or replaces, revoking the old URL) the user's private calendar feed. */
export async function rotateCalendarFeed(): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const userId = await getUserId();
  if (!userId) return { ok: false, error: "unauthenticated" };
  const token = randomBytes(32).toString("base64url");
  const supabase = await createClient();
  const { error } = await supabase
    .from("calendar_feeds")
    .upsert({ user_id: userId, token_hash: hashFeedToken(token), created_at: new Date().toISOString(), last_used_at: null });
  if (error) return { ok: false, error: "failed" };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "www.goalplanner.com.ar";
  const proto = h.get("x-forwarded-proto") ?? "https";
  return { ok: true, url: `${proto}://${host}/api/calendar/${token}.ics` };
}

export async function revokeCalendarFeed(): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_feeds").delete().not("user_id", "is", null);
  return error ? { ok: false, error: "failed" } : { ok: true };
}
