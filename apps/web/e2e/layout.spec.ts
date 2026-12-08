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
