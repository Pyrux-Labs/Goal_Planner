import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signedInUser } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

/** Creates a timed item via the full form on `date` and returns to the calendar week. */
async function createEvent(page: Page, title: string, date: string, time: string, repeat?: "weekly") {
  await page.goto(`/items/new?kind=event&date=${date}`);
  await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill(title);
  await page.locator("main:visible").getByLabel(/^(hora|time)$/i).fill(time);
  await page.locator("main:visible").getByLabel(/duración|duration/i).fill("60");
  if (repeat) await page.locator("main:visible").getByLabel(/^(repetición|repeat)$/i).selectOption(repeat);
  await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
  await expect(page.locator("main:visible").getByText(title)).toBeVisible();
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

test.describe("calendar", () => {
  test("month grid: arrows move between days, Enter opens the day, no a11y violations", async ({ page }) => {
    await signedInUser(page, "mon");
    // The 15th, not today: in the last week of a month the day below is outside the grid.
    await page.goto(`/calendar?d=${iso(new Date()).slice(0, 8)}15`);
    const grid = page.getByRole("grid").filter({ visible: true });
    await expect(grid).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(results.violations).toEqual([]);

    const current = grid.locator('a[tabindex="0"]');
    const start = await current.getAttribute("data-date");
    await current.focus();
    await page.keyboard.press("ArrowDown");
    const moved = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.date);
    const expected = new Date(`${start ?? ""}T12:00:00Z`);
    expected.setUTCDate(expected.getUTCDate() + 7);
    expect(moved).toBe(iso(expected));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`\\?d=${iso(expected)}$`));
  });

  test.describe("week (desktop)", () => {
    test.skip(({ isMobile }) => isMobile, "the week grid is for desktop and tablet");

    test("drag an event to another day and time, then nudge it with Alt+arrows", async ({ page }) => {
      await signedInUser(page, "drag");
      const today = new Date();
      // Monday-based week: use a Wednesday of next week so both days stay in view.
      const monday = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + 7 - ((today.getDay() + 6) % 7)));
      const wed = new Date(monday);
      wed.setUTCDate(monday.getUTCDate() + 2);
      const thu = new Date(monday);
      thu.setUTCDate(monday.getUTCDate() + 3);
      await createEvent(page, "Reunión", iso(wed), "10:00");

      await page.goto(`/calendar?view=week&d=${iso(wed)}`);
      const block = page.locator('[draggable="true"]:visible', { hasText: "Reunión" });
      await expect(block).toBeVisible();
      const columns = page.locator(".grid-rows-\\[repeat\\(96\\,12px\\)\\].grid-cols-12:visible");
      // Thursday is the 4th column on a Monday week; 14:00 = 56 quarter hours × 12 px.
      await block.dragTo(columns.nth(3), { targetPosition: { x: 20, y: 56 * 12 + 4 } });
      // The grab point is the middle of the block (half an hour tall), so it lands at 13:30.
      await expect(block).toHaveAccessibleName(/13:30–14:30/);
      await page.waitForLoadState("networkidle");

      await page.goto(`/?d=${iso(thu)}`);
      await expect(page.locator("main:visible").getByText("Reunión")).toBeVisible();
      await expect(page.locator("main:visible").getByText("13:30", { exact: true })).toBeVisible();

      await page.goto(`/calendar?view=week&d=${iso(thu)}`);
      const moved = page.locator('[draggable="true"]:visible', { hasText: "Reunión" });
      await moved.focus();
      await page.keyboard.press("Alt+ArrowDown");
      await expect(moved).toContainText("13:45");
      await page.waitForLoadState("networkidle");
      await page.reload();
      await expect(page.locator('[draggable="true"]:visible', { hasText: "Reunión" })).toContainText("13:45");
    });

    test("moving one occurrence of a repeating event asks which ones", async ({ page }) => {
      await signedInUser(page, "rmv");
      const t = new Date();
      const day = iso(new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate() + 7 - ((t.getDay() + 6) % 7))));
      await createEvent(page, "Clase", day, "18:00", "weekly");

      await page.goto(`/calendar?view=week&d=${day}`);
      const block = page.locator('[draggable="true"]:visible', { hasText: "Clase" });
      await block.focus();
      await page.keyboard.press("Alt+ArrowRight");
      const dialog = page.getByRole("dialog", { name: /mover|move/i });
      await dialog.getByRole("button", { name: /solo este|only this/i }).click();
      await expect(dialog).toBeHidden();
      await page.waitForLoadState("networkidle");

      // Only that week moved: the next week keeps the original weekday.
      await page.reload();
      await expect(page.locator('[draggable="true"]:visible', { hasText: "Clase" })).toHaveCount(1);
      await page.getByRole("link", { name: /semana siguiente|next week/i }).click();
      const next = page.locator('[draggable="true"]:visible', { hasText: "Clase" });
      await expect(next).toHaveCount(1);
      const axe = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
      expect(axe.violations).toEqual([]);
    });

    test("keyboard shortcuts: N opens a new item, T goes to today, swipe changes day", async ({ page }) => {
      await signedInUser(page, "keys");
      await page.goto("/calendar?view=week&d=2030-01-07");
      await page.waitForLoadState("networkidle"); // shortcuts listen after hydration
      await page.keyboard.press("t");
      await expect(page).not.toHaveURL(/2030-01-07/);
      // N: quick add, or the full form for a focused day.
      await page.keyboard.press("n");
      await expect(page.getByRole("dialog", { name: /agregar|add/i })).toBeVisible();
      await page.keyboard.press("Escape");
      await page.locator("main:visible [data-date]").first().focus();
      await page.keyboard.press("n");
      await expect(page).toHaveURL(/\/items\/new\?date=/);

      await page.goto("/?d=2030-01-07");
      await page.waitForLoadState("networkidle");
      // Swipe across the day's panels (the header above them doesn't move).
      const card = page.locator("main:visible section").filter({ hasText: /agenda/i }).first();
      const box = await card.boundingBox();
      if (!box) throw new Error("no card");
      await page.mouse.move(box.x + box.width * 0.8, box.y + 40);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.2, box.y + 40, { steps: 8 });
      await page.mouse.up();
      await expect(page).toHaveURL(/\?d=2030-01-08$/);
    });
  });
});
