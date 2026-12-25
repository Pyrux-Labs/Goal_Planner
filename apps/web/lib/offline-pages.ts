const WARMED_KEY = "gp:warmed";

/** Asks the service worker to cache the coming days, at most once a day. */
export async function warmAgenda(urls: readonly string[], today: string) {
  try {
    if (localStorage.getItem(WARMED_KEY) === today) return;
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: "WARM", urls });
    localStorage.setItem(WARMED_KEY, today);
  } catch {
    // Private mode or no service worker: offline just covers visited pages.
  }
}

/** Forgets every cached page and answer; the app's own files (the precache) stay, so it still opens offline. */
export async function dropOfflinePages() {
  try {
    localStorage.removeItem(WARMED_KEY);
    const names = await caches.keys();
    await Promise.all(names.filter((name) => !name.includes("precache")).map((name) => caches.delete(name)));
  } catch {
    // Private mode: nothing was kept.
  }
}
