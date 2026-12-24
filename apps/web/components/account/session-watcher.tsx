"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { getBrowserClient } from "@/lib/supabase/browser";

interface SessionWatcherProps {
  supabaseUrl: string;
  supabaseKey: string;
}

/**
 * Listens to auth events app-wide. If the session ends behind the user's back
 * (expired refresh token, signed out in another tab) it shows a modal to sign
 * in again instead of letting pages render as empty.
 */
export function SessionWatcher({ supabaseUrl, supabaseKey }: SessionWatcherProps) {
  const t = useTranslations("auth");
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Subscription to an external event source (not data fetching or animation).
  useEffect(() => {
    let gone = false;
    let stop: (() => void) | undefined;
    getBrowserClient(supabaseUrl, supabaseKey).then(
      (supabase) => {
        if (gone) return;
        const { data } = supabase.auth.onAuthStateChange((event) => {
          const dialog = dialogRef.current;
          if (event === "SIGNED_OUT" && dialog && !dialog.open) dialog.showModal();
        });
        stop = () => data.subscription.unsubscribe();
      },
      () => undefined, // no connection: nothing to watch until the next load
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [supabaseUrl, supabaseKey]);

  const loginHref = `/login?${new URLSearchParams({ next: pathname }).toString()}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="session-expired-title"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[min(92vw,24rem)] rounded-panel bg-surface p-6 text-text backdrop:bg-bg/80"
    >
      <h2 id="session-expired-title" className="text-xl font-semibold">
        {t("expiredTitle")}
      </h2>
      <p className="mt-2 text-muted">{t("expiredBody")}</p>
      <a
        href={loginHref}
        className="mt-6 flex h-11 items-center justify-center rounded-control bg-ember text-sm font-semibold text-on-accent hover:brightness-110"
      >
        {t("expiredAction")}
      </a>
    </dialog>
  );
}
