import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signedInUser } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

test("monthly stats match what was checked, with streaks and no a11y violations", async ({ page }) => {
  await signedInUser(page, "stat");
  // Weekly from Thursday 1 Oct 2026: 1, 8, 15, 22, 29 → five due in October.
  await page.goto("/items/new?kind=habit&date=2026-10-01");
  await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill("Leer");
  await page.locator("main:visible").getByLabel(/^(repetición|repeat)$/i).selectOption("weekly");
  await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
  await expect(page).toHaveURL(/\?d=2026-10-01$/);

  for (const day of ["2026-10-01", "2026-10-08"]) {
    await page.goto(`/?d=${day}`);
    const box = page.locator("main:visible").getByRole("checkbox", { name: /leer/i });
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "true");
    await page.waitForLoadState("networkidle");
  }

  await page.goto("/stats?m=2026-10");
  await expect(page.getByRole("heading", { level: 2, name: /octubre|october/i })).toBeVisible();
  await expect(page.getByText("2/5").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("40%").filter({ visible: true }).first()).toBeVisible();
  const row = page.getByRole("row", { name: /leer/i }).filter({ visible: true });
  // Streak broken on the 15th: current 0, best 2.
  await expect(row.getByRole("cell")).toHaveText(["40%", "0", "2"]);
  await expect(page.getByRole("heading", { name: /tu cielo|your \d{4} sky/i })).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
  expect(results.violations).toEqual([]);
});
