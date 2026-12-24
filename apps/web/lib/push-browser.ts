import { hasPushSubscription, removePushSubscription, savePushSubscription } from "@/lib/push-actions";

type PushState = "unknown" | "unsupported" | "ios-install" | "denied" | "off" | "on";

// A tiny external store: the browser's push state is async and lives outside React.
let state: PushState = "unknown";
let started = false;
const listeners = new Set<() => void>();
function set(next: PushState) {
  state = next;
  for (const l of listeners) l();
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches;

async function subscriptionHere() {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function check() {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return set(isIos() && !isStandalone() ? "ios-install" : "unsupported");
  if (Notification.permission === "denied") return set("denied");
  const sub = await subscriptionHere();
  set(sub ? "on" : "off");
  // It may be from someone who used this browser before. Offline there is no telling: it stays "on".
  if (sub && !(await hasPushSubscription(sub.endpoint).catch(() => true))) set("off");
}

export const pushState = () => state;

export function subscribePushState(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void check();
  }
  return () => {
    listeners.delete(listener);
  };
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replaceAll("-", "+").replaceAll("_", "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Asks for permission and turns this browser's notifications on for the signed-in user; throws when it can't. */
export async function startPush(publicKey: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return set(permission === "denied" ? "denied" : "off");
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  const result = await savePushSubscription(sub.toJSON());
  if (!result.ok) throw new Error(result.error);
  set("on");
}

/** Either half is enough for this browser to stop getting them: one failing doesn't keep the other from running. */
export async function stopPush(): Promise<void> {
  const sub = await subscriptionHere();
  if (sub) await Promise.allSettled([removePushSubscription(sub.endpoint), sub.unsubscribe()]);
  set("off");
  started = false;
}
