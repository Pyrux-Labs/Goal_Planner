import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { login, onboardedUser, signedInUser, signOut, todayHeading, turnOnPush } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const iso = (d: Date) => d.toISOString().slice(0, 10);

async function createEvent(page: Page, title: string, date: string) {
  await page.goto(`/items/new?kind=event&date=${date}`);
  await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill(title);
  await page.locator("main:visible").getByLabel(/^(hora|time)$/i).fill("10:00");
  await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
  await expect(page).toHaveURL(new RegExp(`\\?d=${date}$`));
}

/** The box of a task in Today. */
const checkbox = (page: Page, title: RegExp) => page.locator("main:visible").getByRole("checkbox", { name: title });

/** Adds a task to the Today on screen with the quick sheet. */
async function quickAdd(page: Page, title: string) {
  await page.getByRole("button", { name: /^(nuevo|new)\b/i }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog", { name: /agregar|add/i });
  await dialog.getByRole("textbox", { name: /escribí|type what/i }).fill(title);
  await dialog.getByRole("button", { name: /crear tarea|create task/i }).click();
  await expect(checkbox(page, new RegExp(title, "i"))).toBeVisible();
}

async function addTask(page: Page) {
  await page.goto("/");
  await quickAdd(page, "Regar plantas");
}

/** There is no push service here: localStorage ("e2e:push") plays the browser's subscription. */
const fakePush = (page: Page) =>
  page.addInitScript(() => {
    PushManager.prototype.getSubscription = () => {
      const endpoint = localStorage.getItem("e2e:push");
      const unsubscribe = () => {
        localStorage.removeItem("e2e:push");
        return Promise.resolve(true);
      };
      return Promise.resolve(endpoint ? ({ endpoint, unsubscribe } as PushSubscription) : null);
    };
  });

/** Leaves this browser with the notifications of `user` on. */
async function subscribed(page: Page, user: { id: string; email: string }) {
  const endpoint = `https://push.example/${user.id}`;
  await turnOnPush(user.email, endpoint);
  await page.evaluate((e) => {
    localStorage.setItem("e2e:push", e);
  }, endpoint);
  return endpoint;
}

const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

/** Something the test lets go of when it wants. */
function hold() {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { held, release: () => { release(); } };
}

/** The checks the queue sends from now on, in order. Its first request doesn't get there until `first`. */
async function queueSent(context: BrowserContext, first?: Promise<void>) {
  const sent: boolean[] = [];
  let requests = 0;
  await context.route("**/api/sync", async (route) => {
    const { ops } = route.request().postDataJSON() as { ops: { done: boolean }[] };
    sent.push(...ops.map((op) => op.done));
    if ((requests += 1) === 1) await first;
    await route.continue();
  });
  return sent;
}

/** Waits until the service worker controls the page (first visit installs it). */
async function controlled(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

test("manifest and icons are served", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  const body = (await manifest.json()) as { display: string; icons: { src: string; purpose: string }[] };
  expect(body.display).toBe("standalone");
  expect(body.icons.some((i) => i.purpose === "maskable")).toBe(true);
  for (const icon of body.icons) {
    const res = await request.get(icon.src);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
  expect((await request.get("/serwist/sw.js")).headers()["service-worker-allowed"]).toBe("/");
});

test("saving something leaves the offline file as the deploy built it", async ({ page, request }) => {
  const cache = async () => (await request.get("/serwist/sw.js")).headers()["x-nextjs-cache"];
  await signedInUser(page, "swjs");
  expect(await cache()).toBe("HIT");
  await createEvent(page, "Turno médico", iso(new Date()));
  expect(await cache()).toBe("HIT");
});

test.describe("offline", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "offline + service worker checks run on Chromium");

  test("a check made offline is kept and synced when the network is back", async ({ page, context }) => {
    await signedInUser(page, "off");
    await addTask(page);
    const box = checkbox(page, /regar plantas/i);
    await controlled(page);
    await page.waitForLoadState("networkidle");

    await context.setOffline(true);
    await expect(page.getByRole("status").filter({ hasText: /sin conexión|offline/i })).toBeVisible();
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "true");
    await expect(page.getByText(/guardado sin conexión|saved offline/i)).toBeVisible();

    // Today was cached, so a reload still opens offline.
    await page.reload();
    await expect(page.locator("main:visible")).toBeVisible();

    await context.setOffline(false);
    await page.reload();
    await expect
      .poll(async () => {
        await page.reload();
        return box.getAttribute("aria-checked");
      })
      .toBe("true");
  });

  test("checks the server didn't take wait for whoever made them", async ({ page, context }) => {
    const email = await signedInUser(page, "wait");
    await addTask(page);
    const box = checkbox(page, /regar plantas/i);
    await controlled(page);
    await page.waitForLoadState("networkidle");

    // The network is back but the server isn't: the check is still here when they sign out.
    let tries = 0;
    await context.route("**/api/sync", (route) => {
      tries += 1;
      return route.fulfill({ status: 503 });
    });
    await context.setOffline(true);
    await box.click();
    await expect(page.getByText(/guardado sin conexión|saved offline/i)).toBeVisible();
    await context.setOffline(false);
    await expect.poll(() => tries).toBeGreaterThan(0);
    await signOut(page);
    await context.unroute("**/api/sync");

    // Someone else signs in on the same browser: it isn't sent as theirs.
    const sent: string[] = [];
    context.on("request", (request) => {
      if (request.url().endsWith("/api/sync")) sent.push(request.postData() ?? "");
    });
    await signedInUser(page, "next");
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    expect(sent).toEqual([]);
    // Nor from a page the first person left open.
    const stale = await page.request.post("/api/sync", { data: { userId: crypto.randomUUID(), ops: [] } });
    expect(stale.status()).toBe(409);
    // Nor from one so old that it sends everything stored here, without saying who it is.
    const op = { idem: crypto.randomUUID(), itemId: crypto.randomUUID(), occurrence: "2026-01-01", kind: "entry", done: true };
    const older = await page.request.post("/api/sync", { data: { ops: [{ ...op, userId: crypto.randomUUID() }] } });
    expect(await older.json()).toEqual({ applied: [] });
    await signOut(page);

    await login(page, email);
    await expect(box).toBeVisible();
    await expect
      .poll(async () => {
        await page.reload();
        return box.getAttribute("aria-checked");
      })
      .toBe("true");
  });

  test("the last check wins over an older one still on its way", async ({ page, context }) => {
    await signedInUser(page, "last");
    await addTask(page);
    const box = checkbox(page, /regar plantas/i);
    await controlled(page);
    await page.waitForLoadState("networkidle");

    // Checked offline. Back online, sending it takes a while.
    const { held, release } = hold();
    const sent = await queueSent(context, held);
    await context.setOffline(true);
    await box.click();
    await expect(page.getByText(/guardado sin conexión|saved offline/i)).toBeVisible();
    await context.setOffline(false);
    await expect.poll(() => sent).toEqual([true]);

    // Unchecked meanwhile: it goes out after that one.
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "false");
    release();
    await expect.poll(() => sent).toEqual([true, false]);
    await page.waitForLoadState("networkidle");
    await expect(box).toHaveAttribute("aria-checked", "false");

    // Changed in another tab, it's shown here with the next refresh.
    const other = await context.newPage();
    await other.goto("/");
    await expect(checkbox(other, /regar plantas/i)).toHaveAttribute("aria-checked", "false");
    await checkbox(other, /regar plantas/i).click();
    await other.waitForLoadState("networkidle");
    await other.close();
    await quickAdd(page, "Sacar la basura");
    await expect(box).toHaveAttribute("aria-checked", "true");
  });

  test("two quick clicks end as the second one when the first is lost", async ({ page, context }) => {
    await signedInUser(page, "twice");
    await addTask(page);
    const box = checkbox(page, /regar plantas/i);
    await controlled(page);
    await page.waitForLoadState("networkidle");

    const sent = await queueSent(context);
    const { held, release } = hold();
    let posts = 0;
    await context.route((url) => url.pathname === "/", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      posts += 1;
      if (posts > 1) return route.continue();
      await held;
      return route.abort();
    });
    await box.click();
    await expect.poll(() => posts).toBe(1);
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "false");
    release();
    await expect.poll(() => posts).toBe(2);
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(box).toHaveAttribute("aria-checked", "false");
    expect(sent).toEqual([]); // The lost one wasn't kept to go out later, over the second.
  });

  test("a second click that doesn't get there shows how it was left while it waits", async ({ page, context }) => {
    await signedInUser(page, "second");
    await addTask(page);
    const box = checkbox(page, /regar plantas/i);
    await controlled(page);
    await page.waitForLoadState("networkidle");

    const { held, release } = hold();
    const sent = await queueSent(context, held);
    let posts = 0;
    await context.route((url) => url.pathname === "/", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      posts += 1;
      return posts === 1 ? route.continue() : route.abort();
    });
    await box.click();
    await box.click();
    await expect.poll(() => sent).toEqual([false]);
    await expect(page.getByText(/guardado sin conexión|saved offline/i)).toBeVisible();
    // The server has the first one, and this page knows (the title is struck out). The second is on its way.
    await expect(page.locator("main:visible").getByText("Regar plantas", { exact: true })).toHaveCSS("text-decoration-line", "line-through");
    await expect(box).toHaveAttribute("aria-checked", "false");
    release();
    await page.waitForLoadState("networkidle");
    await expect(box).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await expect(box).toHaveAttribute("aria-checked", "false");
  });

  test("the next days open offline and unknown pages show the offline screen", async ({ page, context }) => {
    await signedInUser(page, "warm");
    await page.goto("/");
    await controlled(page);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const day = iso(new Date(Date.UTC(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate())));
    // Warming runs in the background after the first load.
    await expect
      .poll(() => page.evaluate(async (d) => Boolean(await caches.match(`/?d=${d}`)), day), { timeout: 15_000 })
      .toBe(true);

    await context.setOffline(true);
    await page.goto(`/?d=${day}`);
    await expect(page.locator("main:visible")).toBeVisible();
    await page.goto("/legal/terms");
    await expect(page.getByRole("heading", { level: 1, name: /sin conexión|offline/i })).toBeVisible();
    await context.setOffline(false);
  });

  test("signing out forgets the pages kept for offline use", async ({ page }) => {
    await signedInUser(page, "leave");
    await page.goto("/");
    await controlled(page);
    await page.goto("/settings");
    const kept = () => page.evaluate(async () => Boolean(await caches.match("/settings")));
    await expect.poll(kept).toBe(true);
    await signOut(page);
    await expect.poll(kept).toBe(false);
  });

  test("notifications of whoever used this browser before stop", async ({ page, context }) => {
    await fakePush(page);
    const first = await onboardedUser(page, "push");
    const endpoint = await subscribed(page, first);
    await controlled(page);
    await page.goto("/");
    await expect.poll(() => stored(page, "gp:push-owner")).toBe(first.id);
    expect(await stored(page, "e2e:push")).toBe(endpoint);

    // Their session ends without the button, and someone else signs in.
    await context.clearCookies();
    await onboardedUser(page, "push");
    await expect.poll(() => stored(page, "e2e:push")).toBeNull();
  });

  test("signing out works with the session already closed in another tab", async ({ page, context }) => {
    await fakePush(page);
    const me = await onboardedUser(page, "closed");
    await subscribed(page, me);
    await controlled(page);
    await page.goto("/settings");
    await context.clearCookies();
    await page.getByRole("button", { name: /cerrar sesión|sign out/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await stored(page, "e2e:push")).toBeNull();
  });

  test("a sign-out that doesn't reach the server says so and changes nothing", async ({ page, context }) => {
    await fakePush(page);
    const me = await onboardedUser(page, "stay");
    const endpoint = await subscribed(page, me);
    await controlled(page);
    await page.goto("/settings");
    const settings = (url: URL) => url.pathname === "/settings";
    await context.route(settings, (route) => (route.request().method() === "POST" ? route.abort() : route.fallback()));
    await page.getByRole("button", { name: /cerrar sesión|sign out/i }).click();
    await expect(page.getByRole("alert").filter({ hasText: /no pudimos cerrar la sesión|couldn't sign you out/i })).toBeVisible();
    expect(await stored(page, "e2e:push")).toBe(endpoint);
    await context.unroute(settings);

    // Once it gets there, the server stops them; what's left here goes at the next sign-in, theirs too.
    await page.getByRole("button", { name: /cerrar sesión|sign out/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await login(page, me.email);
    await expect(todayHeading(page)).toBeVisible();
    await expect.poll(() => stored(page, "e2e:push")).toBeNull();
  });
});

test.describe("reminders and calendar feed", () => {
  test.skip(({ isMobile }) => isMobile, "server flows run once, on desktop");

  test("the reminders job needs the cron secret and schedules new reminders", async ({ page, request }) => {
    expect((await request.post("/api/jobs/reminders")).status()).toBe(401);
    expect((await request.post("/api/jobs/reminders", { headers: { authorization: "Bearer nope" } })).status()).toBe(401);

    await signedInUser(page, "rem");
    const later = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    await createEvent(page, "Turno médico", iso(later));
    const res = await request.post("/api/jobs/reminders", { headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` } });
    expect(res.status()).toBe(200);
    const report = (await res.json()) as { scheduled: number };
    expect(report.scheduled).toBeGreaterThanOrEqual(1);
  });

  test("settings: a private .ics feed that can be revoked, no a11y violations", async ({ page, request }) => {
    await signedInUser(page, "feed");
    await createEvent(page, "Dentista", iso(new Date(Date.now() + 86_400_000)));
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: /^(recordatorios|reminders)$/i })).toBeVisible();
    await page.getByRole("button", { name: /crear enlace|create link/i }).click();
    const url = await page.locator("main:visible").getByLabel(/tu enlace privado|your private link/i).inputValue();
    expect(url).toMatch(/\/api\/calendar\/[\w-]{43}\.ics$/);
    await expect(page.getByRole("link", { name: /google calendar/i })).toHaveAttribute("href", /calendar\.google\.com.*webcal/);

    const path = new URL(url).pathname;
    const feed = await request.get(path);
    expect(feed.headers()["content-type"]).toContain("text/calendar");
    expect(await feed.text()).toContain("SUMMARY:Dentista");

    const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(results.violations).toEqual([]);

    await page.getByRole("button", { name: /revocar|revoke/i }).click();
    await expect(page.getByRole("button", { name: /crear enlace|create link/i })).toBeVisible();
    expect((await request.get(path)).status()).toBe(404);
    expect((await request.get("/api/calendar/not-a-token.ics")).status()).toBe(404);
  });
});
