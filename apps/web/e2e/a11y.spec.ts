import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createUser, login, signedInUser, todayHeading, uniqueEmail } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

// Every key screen, in both themes (dark is the default; light via next-themes' storage key).
const PAGES = ["/", "/calendar", "/calendar?view=week", "/goals", "/goals/new", "/stats", "/friends", "/settings", "/settings/connections", "/items/new"];
const PUBLIC = ["/", "/login", "/signup", "/forgot", "/legal/privacy", "/legal/terms", "/docs/connect"];

async function expectNoViolations(page: Page, where: string, theme: string) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("main").filter({ visible: true }).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
  expect(results.violations.map((v) => `${where}: ${v.id} (${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")})`)).toEqual([]);
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem("theme", t);
      }, theme);
    });

    test("key screens have no axe violations", async ({ page }) => {
      await signedInUser(page, `a11y${theme.slice(0, 1)}`);
      for (const path of PAGES) {
        await page.goto(path);
        await expectNoViolations(page, path, theme);
      }
    });

    test("the first run, and the screens of a goal, a habit and a person, have no axe violations", async ({ page }) => {
      const email = uniqueEmail(`axe${theme.slice(0, 1)}`);
      const username = `x${theme.slice(0, 1)}${String(Date.now()).slice(-9)}`;
      const submit = page.locator("main button[type=submit]").last();
      await createUser(email);
      await login(page, email);
      await expect(page).toHaveURL(/\/onboarding\/(welcome|profile)$/);
      await page.goto("/onboarding/welcome");
      await expectNoViolations(page, "welcome", theme);

      await page.goto("/onboarding/profile");
      await expectNoViolations(page, "profile", theme);
      await page.getByLabel(/usuario|username/i).fill(username);
      await submit.click();

      await expect(page).toHaveURL(/\/onboarding\/goal$/);
      await expectNoViolations(page, "goal step", theme);
      await page.getByRole("textbox").first().fill("Leer 12 libros");
      await submit.click();

      await expect(page).toHaveURL(/\/onboarding\/habits\?goal=/);
      await expectNoViolations(page, "habits step", theme);
      await page.getByRole("textbox").first().fill("Leer 20 minutos");
      await submit.click();

      await expect(page).toHaveURL(/\/onboarding\/done$/);
      await expectNoViolations(page, "done step", theme);
      await submit.click();
      await expect(todayHeading(page)).toBeVisible();

      const habit = await page.locator('main a[href^="/items/"]').filter({ visible: true }).first().getAttribute("href");
      await page.goto("/goals");
      const goal = await page.locator('main a[href^="/goals/"]:not([href="/goals/new"])').filter({ visible: true }).first().getAttribute("href");
      for (const path of [String(habit), `${String(habit).split("?")[0] ?? ""}/people`, String(goal), `/u/${username}`]) {
        expect(path).toMatch(/^\/(items|goals|u)\/[\w-]+/);
        await page.goto(path);
        await expectNoViolations(page, path, theme);
      }
    });

    test("public screens have no axe violations", async ({ page }) => {
      for (const path of PUBLIC) {
        await page.goto(path);
        await expectNoViolations(page, path, theme);
      }
    });
  });
}
