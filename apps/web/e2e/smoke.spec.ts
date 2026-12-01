import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("app shell", () => {
  test("signed out, / shows the landing page with no accessibility violations", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1, name: /goals|hábitos|habits/i })).toBeVisible();
    // Every screenshot loads (they come from next/image).
    for (const img of await page.getByRole("img").all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
    await page.getByRole("link", { name: /crear cuenta|sign up/i }).first().click();
    await expect(page).toHaveURL(/\/signup$/);
    await page.goto("/");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
  });

  test("sends a nonce-based CSP and security headers", async ({ request }) => {
    const res = await request.get("/login");
    const csp = res.headers()["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["strict-transport-security"]).toContain("max-age=");
  });

  test("respects the language of the browser", async ({ page, browserName }, info) => {
    test.skip(browserName !== "chromium" || !info.project.name.startsWith("pixel"), "en locale only on the Pixel project");
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
