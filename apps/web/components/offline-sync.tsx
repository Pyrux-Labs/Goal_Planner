"use client";

import { SerwistProvider } from "@serwist/turbopack/react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { warmAgenda } from "@/lib/offline-pages";
import { flush, QUEUE_EVENT, setQueueOwner } from "@/lib/offline-queue";
import { dropOthersPush } from "@/lib/push-browser";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

/**
 * Registers the service worker, replays the offline queue when the network
 * comes back (refreshing server data after), warms the agenda cache and
 * shows when the app is offline. On a browser other people use too, it only
 * sends this person's checks and stops the notifications of whoever was here before.
 */
export function OfflineSync({ userId, today, warmUrls }: { userId: string; today: string; warmUrls: readonly string[] }) {
  const t = useTranslations("shell");
  const router = useRouter();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [syncing, setSyncing] = useState(false);

  // Subscribes to browser events (online / queue changes); not data fetching for render.
  useEffect(() => {
    setQueueOwner(userId);
    let running = false;
    async function sync() {
      if (running || !navigator.onLine) return;
      running = true;
      setSyncing(true);
      try {
        if ((await flush()) > 0) router.refresh();
      } catch {
        // Stays queued; next "online" or queue event retries.
      } finally {
        running = false;
        setSyncing(false);
      }
    }
    void sync();
    if ("serviceWorker" in navigator && navigator.onLine) {
      void warmAgenda(warmUrls, today);
      void dropOthersPush(userId);
    }
    window.addEventListener("online", sync);
    window.addEventListener(QUEUE_EVENT, sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener(QUEUE_EVENT, sync);
    };
  }, [router, today, userId, warmUrls]);

  return (
    <SerwistProvider swUrl="/serwist/sw.js" cacheOnNavigation={false} reloadOnOnline={false}>
      <p
        role="status"
        className="pointer-events-none fixed inset-x-0 top-2 z-30 mx-auto w-fit rounded-full bg-overlay px-3 py-1 text-xs font-medium text-muted empty:hidden"
      >
        {!online ? t("offline") : syncing ? t("syncing") : ""}
      </p>
    </SerwistProvider>
  );
}
