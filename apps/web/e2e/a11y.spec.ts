import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signedInUser } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

// Every key screen, in both themes (dark is the default; light via next-themes' storage key).
const PAGES = ["/", "/calendar", "/calendar?view=week", "/goals", "/stats", "/friends", "/settings", "/settings/connections", "/items/new"];

for (const theme of ["dark", "light"] as const) {
  test(`key screens have no axe violations in the ${theme} theme`, async ({ page }) => {
    await signedInUser(page, `a11y${theme.slice(0, 1)}`);
    await page.evaluate((t) => {
      localStorage.setItem("theme", t);
    }, theme);
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator("main").filter({ visible: true }).first()).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
      expect(results.violations.map((v) => `${path}: ${v.id} (${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")})`)).toEqual([]);
    }
  });
}

test("public screens have no axe violations", async ({ page }) => {
  for (const path of ["/login", "/signup", "/forgot", "/legal/privacy", "/legal/terms", "/docs/connect"]) {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(results.violations.map((v) => `${path}: ${v.id}`)).toEqual([]);
  }
});
