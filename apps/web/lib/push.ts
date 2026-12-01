import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { serverEnv } from "@/lib/env";

export interface PushSubscriptionRow {
  id: string;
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

/** Sends one notification. "gone" means the browser dropped the subscription: delete it. */
export async function sendPush(sub: PushSubscriptionRow, payload: PushPayload): Promise<PushResult> {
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
