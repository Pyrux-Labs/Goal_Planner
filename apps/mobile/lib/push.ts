import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { Platform } from "react-native";
import { supabase } from "./supabase";

export type PushState = "enabled" | "denied" | "unsupported" | "failed";

// Notifications that arrive with the app open still show as a banner.
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function projectId(): string | null {
  const extra: unknown = Constants.expoConfig?.extra;
  if (typeof extra !== "object" || extra === null) return null;
  const eas: unknown = (extra as { eas?: unknown }).eas;
  if (typeof eas !== "object" || eas === null) return null;
  const id: unknown = (eas as { projectId?: unknown }).projectId;
  return typeof id === "string" ? id : null;
}

type TokenResult = { token: string } | { state: Exclude<PushState, "enabled"> };

async function token(ask: boolean): Promise<TokenResult> {
  if (Platform.OS === "web" || !Device.isDevice) return { state: "unsupported" };
  const id = projectId();
  if (!id) return { state: "failed" };
  if (Platform.OS === "android") {
    // The server sends to this channel (apps/web/lib/expo-push.ts).
    await Notifications.setNotificationChannelAsync("reminders", {
      name: "Recordatorios",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== Notifications.PermissionStatus.GRANTED && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== Notifications.PermissionStatus.GRANTED) return { state: "denied" };
  return { token: (await Notifications.getExpoPushTokenAsync({ projectId: id })).data };
}

/** Asks for permission and saves this phone's Expo token as a push subscription. */
export async function enablePush(): Promise<PushState> {
  try {
    const result = await token(true);
    if ("state" in result) return result.state;
    // A token already saved (this or another account) stays as it is.
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        { kind: "expo", endpoint: result.token, user_agent: `${Platform.OS} ${Device.modelName ?? ""}`.trim().slice(0, 300) },
        { onConflict: "endpoint", ignoreDuplicates: true },
      );
    return error ? "failed" : "enabled";
  } catch {
    return "failed";
  }
}

/** Removes this phone's subscription (sign out, or the user turns it off). */
export async function disablePush(): Promise<void> {
  try {
    const result = await token(false);
    if ("token" in result) await supabase.from("push_subscriptions").delete().eq("endpoint", result.token);
  } catch {
    // Nothing to remove: the server drops tokens Expo reports as gone.
  }
}

/** Current state without asking: shown in Settings. */
export async function pushState(): Promise<PushState | "off"> {
  try {
    const result = await token(false);
    if ("state" in result) return result.state;
    const { data } = await supabase.from("push_subscriptions").select("id").eq("endpoint", result.token).limit(1);
    return data && data.length > 0 ? "enabled" : "off";
  } catch {
    return "failed";
  }
}

/** "/?d=2026-12-07" from a tapped notification → the date to open, if any. */
export function dateFromUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const match = /[?&]d=(\d{4}-\d{2}-\d{2})/.exec(url);
  return match?.[1] ?? null;
}

const urlOf = (response: Notifications.NotificationResponse | null): unknown => response?.notification.request.content.data?.url;

// Tapping a reminder with the app running opens its day. Registered once, at import.
Notifications.addNotificationResponseReceivedListener((response) => {
  const d = dateFromUrl(urlOf(response));
  if (!d) return;
  try {
    router.navigate({ pathname: "/", params: { d } });
  } catch {
    // Navigation not mounted yet (cold start): Today reads launchDate() instead.
  }
});

/** The day of the reminder that opened the app, if one did. */
export function launchDate(): string | null {
  return Platform.OS === "web" ? null : dateFromUrl(urlOf(Notifications.getLastNotificationResponse()));
}
