"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, useTransition } from "react";
import { sendTestPush } from "@/lib/push-actions";
import { pushState, startPush, stopPush, subscribePushState } from "@/lib/push-browser";

const button = "flex h-11 items-center justify-center rounded-control px-4 text-sm font-semibold disabled:opacity-60";

/**
 * Two-step permission: our own explanation and button first, the browser
 * prompt only after the user asks for it (a denied prompt can't be re-asked).
 */
export function PushSettings({ publicKey }: { publicKey: string | null }) {
  const t = useTranslations("notifications");
  const current = useSyncExternalStore(subscribePushState, pushState, () => "unknown" as const);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!publicKey) return <p className="text-sm text-muted">{t("notConfigured")}</p>;

  function enable(key: string) {
    setMessage(null);
    startTransition(async () => {
      try {
        await startPush(key);
      } catch {
        setMessage(t("failed"));
      }
    });
  }

  function disable() {
    setMessage(null);
    startTransition(stopPush);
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
