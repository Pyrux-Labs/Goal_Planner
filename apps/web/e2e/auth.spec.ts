import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  PASSWORD,
  completeOnboarding,
  createUser,
  deleteUser,
  login,
  onboardedUser,
  readCode,
  signOutEverywhere,
  todayHeading,
  uniqueEmail,
} from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

test.describe("guards", () => {
  test("private pages send you to login keeping the return path", async ({ page }) => {
    const email = uniqueEmail("guard");
    await createUser(email);

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);

    await page.getByLabel(/^email$/i).fill(email);
    await page.getByLabel(/contraseña|password/i).fill(PASSWORD);
    await page.getByRole("button", { name: /^(entrar|sign in)$/i }).click();
    // No username yet: onboarding first, then the app.
    await completeOnboarding(page, `g${String(Date.now()).slice(-8)}`);
  });

  for (const path of ["/login", "/signup", "/legal/privacy", "/legal/terms"]) {
    test(`${path} has no accessibility violations`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
      expect(results.violations).toEqual([]);
    });
  }

  test("wrong password shows an error without saying which part failed", async ({ page }) => {
    await login(page, uniqueEmail("nobody"), "wrongpass1");
    // By text: Next's route announcer is also role="alert".
    await expect(page.getByText(/no coinciden|don't match/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("account lifecycle", () => {
  test.skip(({ isMobile }) => isMobile, "multi-step flows run once, on desktop");

  test("a session closed, or an account deleted, on another device ends at sign in", async ({ page }) => {
    const { id, email } = await onboardedUser(page, "closed");

    await signOutEverywhere(email);
    await page.goto("/goals");
    await expect(page).toHaveURL(/\/login$/);
    await login(page, email);
    await expect(todayHeading(page)).toBeVisible();

    await deleteUser(id);
    await page.goto("/goals");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel(/^email$/i)).toBeVisible();
  });

  test("signing out closes the session of this device only", async ({ page, browser }) => {
    const { email } = await onboardedUser(page, "device");
    const phone = await (await browser.newContext()).newPage();
    await login(phone, email);
    await expect(todayHeading(phone)).toBeVisible();

    await page.goto("/settings");
    await page.getByRole("button", { name: /cerrar sesión|sign out/i }).click();
    await expect(page).toHaveURL(/\/login$/);

    await phone.goto("/goals");
    await expect(phone).toHaveURL(/\/goals$/);
    await phone.context().close();
  });

  test("sign up with a code, onboard, export, sign out, sign in, delete", async ({ page }) => {
    const email = uniqueEmail("life");
    const username = `u${String(Date.now()).slice(-9)}`;

    await page.goto("/signup");
    await page.getByLabel(/^email$/i).fill(email);
    await page.getByLabel(/^(contraseña|password)$/i).fill(PASSWORD);
    await page.getByRole("button", { name: /crear cuenta|create account/i }).click();

    await expect(page).toHaveURL(/\/verify\?email=/);
    await page.getByLabel(/código|code/i).fill(await readCode(email));
    await page.getByRole("button", { name: /confirmar|confirm/i }).click();

    await completeOnboarding(page, username);

    await page.getByRole("link", { name: /ajustes|settings/i }).click();
    await expect(page.getByRole("heading", { level: 1, name: /ajustes|settings/i })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(results.violations).toEqual([]);

    const exported = await page.request.get("/api/export?format=json");
    expect(exported.ok()).toBe(true);
    const body = (await exported.json()) as { profile: { username: string } };
    expect(body.profile.username).toBe(username);

    const ics = await page.request.get("/api/export?format=ics");
    expect(await ics.text()).toContain("BEGIN:VCALENDAR");

    await page.getByRole("button", { name: /cerrar sesión|sign out/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await page.request.get("/api/export")).status()).toBe(401);

    await login(page, email);
    await expect(todayHeading(page)).toBeVisible();

    await page.goto("/settings");
    await page.getByLabel(/escribí tu email|type your email/i).fill("wrong@e2e.local");
    await page.getByRole("button", { name: /borrar mi cuenta|delete my account/i }).click();
    await expect(page.getByText(/no coincide|doesn't match/i)).toBeVisible();

    await page.getByLabel(/escribí tu email|type your email/i).fill(email);
    await page.getByRole("button", { name: /borrar mi cuenta|delete my account/i }).click();
    await expect(page).toHaveURL(/\/login$/);

    await login(page, email);
    await expect(page.getByText(/no coinciden|don't match/i)).toBeVisible();
  });

  test("an expired session goes back to login, never to an empty page", async ({ page, context }) => {
    const email = uniqueEmail("expired");
    await createUser(email);
    await login(page, email);
    await completeOnboarding(page, `e${String(Date.now()).slice(-9)}`);

    await context.clearCookies();
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
  });

  test("forms sent after the session changed in another tab end where they should", async ({ page, context }) => {
    const { email } = await onboardedUser(page, "tabs");
    await page.goto("/goals/new");
    await page.locator("main:visible").getByLabel(/^(nombre|name)$/i).fill("Leer");
    await context.clearCookies();
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(page).toHaveURL(/\/login$/);

    const other = await context.newPage();
    await login(other, email);
    await expect(todayHeading(other)).toBeVisible();
    await page.getByLabel(/^email$/i).fill(email);
    await page.getByLabel(/contraseña|password/i).fill(PASSWORD);
    await page.getByRole("button", { name: /^(entrar|sign in)$/i }).click();
    await expect(todayHeading(page)).toBeVisible();
  });

  test("forgot password with a code", async ({ page }) => {
    const email = uniqueEmail("reset");
    await createUser(email);
    await page.goto("/forgot");
    await page.getByLabel(/^email$/i).fill(email);
    await page.getByRole("button", { name: /mandar código|send code/i }).click();
    await expect(page).toHaveURL(/\/reset\?email=/);
    await page.getByLabel(/código|code/i).fill(await readCode(email));
    await page.getByLabel(/contraseña nueva|new password/i).fill("brandnew2027");
    await page.getByRole("button", { name: /guardar y entrar|save and sign in/i }).click();
    await expect(page).toHaveURL(/\/onboarding\/(welcome|profile)$/);
  });
});
