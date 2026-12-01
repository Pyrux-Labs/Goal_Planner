/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import { ExpirationPlugin, NetworkFirst, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const PAGES = "pages";
const OFFLINE = "/~offline";

/** A redirect means the session ended (→ /login): never cache it, and drop what we had. */
const sessionGuard = {
  cacheWillUpdate: async ({ response }: { response: Response }) => {
    if (response.redirected || new URL(response.url).pathname.startsWith("/login")) {
      await caches.delete(PAGES);
      return null;
    }
    return response.status === 200 ? response : null;
  },
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST ?? [],
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      // Full-page loads (and the fallback Next does when an RSC fetch fails offline).
      matcher: ({ request, sameOrigin, url }) => sameOrigin && request.mode === "navigate" && !url.pathname.startsWith("/api/"),
      handler: new NetworkFirst({
        cacheName: PAGES,
        networkTimeoutSeconds: 4,
        plugins: [sessionGuard, new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 14 * 24 * 60 * 60 })],
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [{ url: OFFLINE, matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();

// ------------------------------------------------------------- warm agenda
interface WarmMessage {
  type: "WARM";
  urls: string[];
}
const isWarm = (data: unknown): data is WarmMessage =>
  typeof data === "object" && data !== null && (data as { type?: unknown }).type === "WARM" && Array.isArray((data as { urls?: unknown }).urls);

/** Caches the next days of the agenda so they open offline. Same-origin paths only. */
async function warm(urls: readonly string[]) {
  const cache = await caches.open(PAGES);
  for (const path of urls.slice(0, 31)) {
    if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) continue;
    try {
      const response = await fetch(path, { credentials: "same-origin", headers: { accept: "text/html" } });
      const kept = await sessionGuard.cacheWillUpdate({ response });
      if (!kept) return; // signed out: stop
      await cache.put(path, kept);
    } catch {
      return; // offline again
    }
  }
}

self.addEventListener("message", (event) => {
  if (isWarm(event.data)) event.waitUntil(warm(event.data.urls));
});

// -------------------------------------------------------------------- push
interface PushData {
  title: string;
  body: string;
  tag: string;
  url: string;
}

function pushData(event: PushEvent): PushData | null {
  try {
    const raw: unknown = event.data?.json();
    if (typeof raw !== "object" || raw === null) return null;
    const { title, body, tag, url } = raw as Record<string, unknown>;
    if (typeof title !== "string") return null;
    return {
      title,
      body: typeof body === "string" ? body : "",
      tag: typeof tag === "string" ? tag : "goal-planner",
      url: typeof url === "string" && url.startsWith("/") ? url : "/",
    };
  } catch {
    return null;
  }
}

self.addEventListener("push", (event) => {
  const data = pushData(event);
  if (!data) return;
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      icon: "/icons/192.png",
      badge: "/icons/192.png",
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data: unknown = event.notification.data;
  const path = typeof data === "object" && data !== null && typeof (data as { url?: unknown }).url === "string" ? (data as { url: string }).url : "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        await existing.navigate(path);
      } else {
        await self.clients.openWindow(path);
      }
    })(),
  );
});
