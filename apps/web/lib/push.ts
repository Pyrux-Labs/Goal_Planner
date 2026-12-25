import "server-only";
import type { Database } from "@gp/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, WebPushError } from "web-push";
import { serverEnv } from "@/lib/env";
import { expoMessage, expoResult } from "@/lib/expo-push";
import { isPushEndpoint } from "@/lib/push-hosts";
import { sendToAll } from "@/lib/push-queue";

export interface PushSubscriptionRow {
  id: string;
  kind: string;
  endpoint: string;
  keys: unknown;
}

export interface PushPayload {
  title: string;
  body: string;
  /** Same tag replaces an earlier notification instead of stacking. */
  tag: string;
  url: string;
}

export type PushResult = "sent" | "gone" | "failed";

function keysOf(value: unknown): { p256dh: string; auth: string } | null {
  if (typeof value !== "object" || value === null) return null;
  const { p256dh, auth } = value as Record<string, unknown>;
  return typeof p256dh === "string" && typeof auth === "string" ? { p256dh, auth } : null;
}

async function sendExpo(token: string, payload: PushPayload): Promise<PushResult> {
  const { url, accessToken } = serverEnv.expoPush;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(expoMessage(token, payload)),
      signal: AbortSignal.timeout(10_000),
    });
    return expoResult(res.status, await res.json().catch(() => null));
  } catch {
    return "failed";
  }
}

/** Sends one notification. "gone" means the browser or the app dropped the subscription: delete it. */
export async function sendPush(sub: PushSubscriptionRow, payload: PushPayload): Promise<PushResult> {
  if (sub.kind === "expo") return sendExpo(sub.endpoint, payload);
  const vapid = serverEnv.vapid;
  const keys = keysOf(sub.keys);
  if (!vapid || !keys || !isPushEndpoint(sub.endpoint)) return "failed";
  try {
    await sendNotification({ endpoint: sub.endpoint, keys }, JSON.stringify(payload), {
      vapidDetails: vapid,
      TTL: 60 * 60,
      urgency: "high",
      timeout: 10_000,
    });
    return "sent";
  } catch (error) {
    if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) return "gone";
    return "failed";
  }
}

/** 50 people × 20 devices each (push_subscriptions_cap) = the 1000 rows PostgREST returns at most. */
const PEOPLE_PER_QUERY = 50;

/** Sends each notification to every device of its person and forgets the devices that are gone. */
export async function deliver(admin: SupabaseClient<Database>, batch: readonly { userId: string; payload: PushPayload }[]) {
  const payloads = new Map<string, PushPayload[]>();
  for (const { userId, payload } of batch) payloads.set(userId, [...(payloads.get(userId) ?? []), payload]);
  const users = [...payloads.keys()];
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(users.length / PEOPLE_PER_QUERY) }, async (_, i) => {
      const { data, error } = await admin
        .from("push_subscriptions")
        .select("id, user_id, kind, endpoint, keys")
        .in("user_id", users.slice(i * PEOPLE_PER_QUERY, (i + 1) * PEOPLE_PER_QUERY));
      if (error) throw new Error(error.message);
      return data;
    }),
  );
  const { sent, gone } = await sendToAll(pages.flat(), payloads, sendPush);
  if (gone.length > 0) await admin.from("push_subscriptions").delete().in("id", gone);
  return { sent, gone: gone.length };
}
