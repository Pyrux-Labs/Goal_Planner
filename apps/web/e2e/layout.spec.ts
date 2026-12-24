import { expect, test } from "@playwright/test";
import { signedInUser, todayHeading } from "./support";

test("Today uses the screen: sidebar on desktop, tab bar on phones", async ({ page, isMobile }) => {
  await signedInUser(page, "layout");
  await expect(todayHeading(page)).toBeVisible();
  const main = page.getByRole("heading", { level: 1 }).filter({ visible: true }).locator("xpath=ancestor::main[1]");
  if (isMobile) {
    await expect(page.getByRole("navigation", { name: /principal|main/i }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.locator("aside").filter({ visible: true })).toHaveCount(0);
  } else {
    await expect(page.locator("aside").filter({ visible: true }).first()).toBeVisible();
    const box = await main.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(900);
  }
});

test("a collapsed sidebar stays collapsed after a reload", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have a tab bar, no sidebar");
  await signedInUser(page, "sidebar");
  await expect(todayHeading(page)).toBeVisible();
  const sidebar = page.locator("aside").filter({ visible: true }).first();
  await sidebar.getByRole("button", { name: /^(achicar menú|collapse menu)$/i }).click();
  const expand = sidebar.getByRole("button", { name: /^(expandir menú|expand menu)$/i });
  await expect(expand).toBeVisible();

  await page.reload();
  await expect(expand).toBeVisible();
  expect((await sidebar.boundingBox())?.width ?? 999).toBeLessThan(120);

  await expand.click();
  await page.reload();
  await expect(sidebar.getByRole("button", { name: /^(achicar menú|collapse menu)$/i })).toBeVisible();
});
