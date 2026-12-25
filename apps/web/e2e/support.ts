import { expect, type Page } from "@playwright/test";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54621";
const SECRET_KEY = process.env.E2E_SUPABASE_SECRET_KEY ?? "";
const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54624";

export const PASSWORD = "planner2026";

export function uniqueEmail(tag: string): string {
  return `${tag}-${String(Date.now())}-${Math.random().toString(36).slice(2, 8)}@e2e.local`;
}

/** A username nobody has. The clock alone repeats between two runs at once. */
export const uniqueName = (tag: string) => `${tag}${Math.random().toString(36).slice(2, 11)}`;

interface MailpitList {
  messages: { ID: string; To: { Address: string }[] }[];
}

/** Reads the 6-digit code from the latest email sent to `email` (Mailpit API), waiting for it. */
export async function readCode(email: string): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const list = (await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()) as MailpitList;
        const id = list.messages[0]?.ID;
        if (!id) return undefined;
        const msg = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${id}`)).json()) as { Text: string; HTML: string };
        code = /\b(\d{6})\b/.exec(msg.Text || msg.HTML)?.[1];
        return code;
      },
      { timeout: 15_000 },
    )
    .toMatch(/^\d{6}$/);
  return code ?? "";
}

/** Creates a confirmed user through the Auth admin API (fast path for tests that don't test signup). */
export async function createUser(email: string): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: SECRET_KEY, Authorization: `Bearer ${SECRET_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`createUser failed: ${String(res.status)} ${await res.text()}`);
  const user = (await res.json()) as { id: string };
  return user.id;
}

/** What closing the account on another device does. */
export async function deleteUser(id: string): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, {
    method: "DELETE",
    headers: { apikey: SECRET_KEY, Authorization: `Bearer ${SECRET_KEY}` },
  });
  if (!res.ok) throw new Error(`deleteUser failed: ${String(res.status)} ${await res.text()}`);
}

/** A request made as `email`, signed in on "another device". */
async function asUser(email: string, path: string, body?: unknown): Promise<void> {
  const signedIn = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: SECRET_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const { access_token } = (await signedIn.json()) as { access_token: string };
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method: "POST",
    headers: { apikey: SECRET_KEY, Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`${path} failed: ${String(res.status)} ${await res.text()}`);
}

/** Closes every session of the account. */
export const signOutEverywhere = (email: string) => asUser(email, "/auth/v1/logout?scope=global");

/** Leaves `email` with notifications on for a browser whose subscription is `endpoint`. */
export const turnOnPush = (email: string, endpoint: string) =>
  asUser(email, "/rest/v1/rpc/save_web_push", { p_endpoint: endpoint, p_keys: { p256dh: "p".repeat(40), auth: "a".repeat(20) } });

/** The button in Settings. */
export async function signOut(page: Page): Promise<void> {
  await page.goto("/settings");
  await page.getByRole("button", { name: /cerrar sesión|sign out/i }).click();
  await expect(page).toHaveURL(/\/login$/);
}

export async function login(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/contraseña|password/i).fill(password);
  await page.getByRole("button", { name: /^(entrar|sign in)$/i }).click();
}

/** The heading of Today (h1 "Hoy" / "Today"), the end of every first run. */
export const todayHeading = (page: Page) => page.getByRole("heading", { level: 1, name: /^(hoy|today)$/i }).filter({ visible: true });

/** First run the short way: profile, skip the goal and the habits, finish. */
export async function completeOnboarding(page: Page, username: string): Promise<void> {
  await expect(page).toHaveURL(/\/onboarding\/(welcome|profile)$/);
  await page.goto("/onboarding/profile");
  await page.getByLabel(/usuario|username/i).fill(username);
  await page.locator("main button[type=submit]").click();
  await expect(page).toHaveURL(/\/onboarding\/goal$/);
  await page.getByRole("link", { name: /saltear por ahora|skip for now/i }).click();
  await expect(page).toHaveURL(/\/onboarding\/habits$/);
  await page.getByRole("link", { name: /saltear por ahora|skip for now/i }).click();
  await expect(page).toHaveURL(/\/onboarding\/done$/);
  await page.getByRole("button", { name: /ir a hoy|go to today/i }).click();
  await expect(todayHeading(page)).toBeVisible();
}

/** A fresh, onboarded user signed in on `page`, with its username. */
export async function onboardedUser(page: Page, tag: string): Promise<{ id: string; email: string; username: string }> {
  const email = uniqueEmail(tag);
  const username = uniqueName(tag.slice(0, 6));
  const id = await createUser(email);
  await login(page, email);
  await completeOnboarding(page, username);
  return { id, email, username };
}

/** A fresh, onboarded user signed in on `page`. */
export async function signedInUser(page: Page, tag: string): Promise<string> {
  return (await onboardedUser(page, tag)).email;
}
