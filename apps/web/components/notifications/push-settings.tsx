"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, useTransition } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/lib/push-actions";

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

async function check() {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return set(isIos() && !isStandalone() ? "ios-install" : "unsupported");
  if (Notification.permission === "denied") return set("denied");
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  set(sub ? "on" : "off");
}

function subscribe(listener: () => void) {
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

const button = "flex h-11 items-center justify-center rounded-control px-4 text-sm font-semibold disabled:opacity-60";

/**
 * Two-step permission: our own explanation and button first, the browser
 * prompt only after the user asks for it (a denied prompt can't be re-asked).
 */
export function PushSettings({ publicKey }: { publicKey: string | null }) {
  const t = useTranslations("notifications");
  const current = useSyncExternalStore(subscribe, () => state, () => "unknown" as const);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!publicKey) return <p className="text-sm text-muted">{t("notConfigured")}</p>;

  function enable(key: string) {
    setMessage(null);
    startTransition(async () => {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        set(permission === "denied" ? "denied" : "off");
        return;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
        const result = await savePushSubscription(sub.toJSON());
        if (!result.ok) throw new Error(result.error);
        set("on");
      } catch {
        setMessage(t("failed"));
      }
    });
  }

  function disable() {
    setMessage(null);
    startTransition(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      set("off");
    });
  }

  function test() {
    setMessage(null);
    startTransition(async () => {
      const result = await sendTestPush();
      setMessage(result.ok ? t("testSent") : t("failed"));
    });
  }

  return (
    <div className="flex flex-col gap-3" aria-busy={pending}>
      <p className="text-sm text-muted">{t("body")}</p>
      {current === "ios-install" ? (
        <p className="rounded-control bg-raised p-3 text-sm">{t("iosInstall")}</p>
      ) : current === "unsupported" ? (
        <p className="text-sm text-muted">{t("unsupported")}</p>
      ) : current === "denied" ? (
        <p className="text-sm text-muted">{t("denied")}</p>
      ) : current === "on" ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" disabled={pending} onClick={test} className={`${button} flex-1 bg-raised hover:bg-overlay`}>
            {t("test")}
          </button>
          <button type="button" disabled={pending} onClick={disable} className={`${button} flex-1 border border-line hover:bg-raised`}>
            {t("disable")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={pending || current === "unknown"}
          onClick={() => {
            enable(publicKey);
          }}
          className={`${button} bg-ember text-on-accent shadow-panel transition-[filter] hover:brightness-110`}
        >
          {t("enable")}
        </button>
      )}
      <p role="status" className="text-sm text-muted empty:hidden">
        {message}
      </p>
    </div>
  );
}
