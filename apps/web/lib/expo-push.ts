/** Expo push (native app): message shape and ticket parsing, kept pure for tests. */

export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  data: { url: string };
  sound: "default";
  priority: "high";
  channelId: "reminders";
  ttl: number;
  /** Same tag replaces an earlier notification instead of stacking (Android). */
  collapseId?: string;
}

export function expoMessage(token: string, payload: { title: string; body: string; tag: string; url: string }): ExpoMessage {
  return {
    to: token,
    title: payload.title,
    body: payload.body,
    data: { url: payload.url },
    sound: "default",
    priority: "high",
    channelId: "reminders",
    ttl: 60 * 60,
    collapseId: payload.tag,
  };
}

/**
 * Reads Expo's response for a single message. "gone" (DeviceNotRegistered) means the app was
 * uninstalled or the token changed: the subscription can be deleted.
 */
export function expoResult(status: number, body: unknown): "sent" | "gone" | "failed" {
  if (status < 200 || status >= 300 || typeof body !== "object" || body === null) return "failed";
  const data: unknown = (body as { data?: unknown }).data;
  const ticket: unknown = Array.isArray(data) ? data[0] : data;
  if (typeof ticket !== "object" || ticket === null) return "failed";
  const { status: ticketStatus, details } = ticket as { status?: unknown; details?: unknown };
  if (ticketStatus === "ok") return "sent";
  const error = typeof details === "object" && details !== null ? (details as { error?: unknown }).error : undefined;
  return error === "DeviceNotRegistered" ? "gone" : "failed";
}
