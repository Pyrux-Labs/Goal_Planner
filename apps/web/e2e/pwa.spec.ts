import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { login, onboardedUser, signedInUser, signOut, turnOnPush } from "./support";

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

/** Adds "Regar plantas" to Today with the quick sheet. */
async function addTask(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /^(nuevo|new)\b/i }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog", { name: /agregar|add/i });
  await dialog.getByRole("textbox", { name: /escribí|type what/i }).fill("Regar plantas");
  await dialog.getByRole("button", { name: /crear tarea|create task/i }).click();
  await expect(checkbox(page, /regar plantas/i)).toBeVisible();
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
    // There is no push service here: localStorage plays the browser's subscription.
    await page.addInitScript(() => {
      PushManager.prototype.getSubscription = () => {
        const endpoint = localStorage.getItem("e2e:push");
        const unsubscribe = () => {
          localStorage.removeItem("e2e:push");
          return Promise.resolve(true);
        };
        return Promise.resolve(endpoint ? ({ endpoint, unsubscribe } as PushSubscription) : null);
      };
    });
    const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key);

    const first = await onboardedUser(page, "push");
    const endpoint = `https://push.example/${first.id}`;
    await turnOnPush(first.email, endpoint);
    await page.evaluate((e) => {
      localStorage.setItem("e2e:push", e);
    }, endpoint);
    await controlled(page);
    await page.goto("/");
    await expect.poll(() => stored("gp:push-owner")).toBe(first.id);
    expect(await stored("e2e:push")).toBe(endpoint);

    // Their session ends without the button, and someone else signs in.
    await context.clearCookies();
    await onboardedUser(page, "push");
    await expect.poll(() => stored("e2e:push")).toBeNull();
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
