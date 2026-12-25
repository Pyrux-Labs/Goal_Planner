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
  // It may be from someone who used this browser before. With no telling (offline), it stays "on".
  if (sub && (await isMine(sub)) === false) set("off");
}

const isMine = (sub: PushSubscription) => hasPushSubscription(sub.endpoint).catch(() => null);

/** Who this browser's subscription is known to belong to, so it is asked once and not on every visit. */
const OWNER_KEY = "gp:push-owner";

/** Someone whose session ended without signing out would keep getting their notifications here, in front of `userId`. */
export async function dropOthersPush(userId: string): Promise<void> {
  try {
    if (localStorage.getItem(OWNER_KEY) === userId) return;
    const sub = await subscriptionHere();
    if (!sub) return;
    const mine = await isMine(sub);
    if (mine) localStorage.setItem(OWNER_KEY, userId);
    if (mine === false) await dropPush();
  } catch {
    // Private mode, or no push service: nothing to stop.
  }
}

/** The browser's half alone: with its subscription gone, whatever is sent to it is refused. */
export async function dropPush(): Promise<void> {
  await (await subscriptionHere())?.unsubscribe();
  set("off");
}

/** The subscription to stop when signing out, if there is one. Whoever signs in next, same person or not, is checked again. */
export async function pushToLeave(): Promise<string | null> {
  started = false;
  try {
    localStorage.removeItem(OWNER_KEY);
    return (await subscriptionHere())?.endpoint ?? null;
  } catch {
    return null;
  }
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
  // Whoever it was, it's this person's now.
  localStorage.removeItem(OWNER_KEY);
  set("on");
}

/** Either half is enough for this browser to stop getting them: one failing doesn't keep the other from running. */
export async function stopPush(): Promise<void> {
  const sub = await subscriptionHere();
  if (sub) await Promise.allSettled([removePushSubscription(sub.endpoint), sub.unsubscribe()]);
  set("off");
  started = false;
}
