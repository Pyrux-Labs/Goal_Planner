import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { serverEnv } from "@/lib/env";
import { expoMessage, expoResult } from "@/lib/expo-push";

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
  if (!vapid || !keys) return "failed";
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
