import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signedInUser, todayHeading } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

async function quickAdd(page: Page, text: string) {
  await page.getByRole("button", { name: /^(nuevo|new)\b/i }).filter({ visible: true }).first().click();
  const sheet = page.getByRole("dialog", { name: /agregar|add/i });
  await sheet.getByRole("textbox", { name: /escribí|type what/i }).fill(text);
  return sheet;
}

/** The visible screen (Next keeps the previous route mounted but hidden). */
const dayCard = (page: Page) => page.locator("main:visible");

test.describe("quick add", () => {
  test("parses, previews and creates an event on the right day", async ({ page, locale }) => {
    await signedInUser(page, "qa");
    const es = locale?.startsWith("es") ?? true;
    const sheet = await quickAdd(page, es ? "Dentista pasado mañana a las 10" : "Dentista the day after tomorrow at 10am");
    await expect(sheet.getByRole("radio", { name: /^(evento|event)$/i })).toBeChecked();
    // One title field: the parsed title is shown, not asked again.
    await expect(sheet.getByText("Dentista", { exact: true })).toBeVisible();
    await expect(sheet.getByLabel(/^(hora|time)$/i)).toHaveValue("10:00");
    await sheet.getByRole("button", { name: /crear evento|create event/i }).click();

    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\?d=\d{4}-\d{2}-\d{2}$/);
    await expect(dayCard(page).getByText("Dentista")).toBeVisible();
    await expect(dayCard(page).getByText("10:00", { exact: true })).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a habit from a phrase repeats on its weekdays", async ({ page, locale }) => {
    await signedInUser(page, "qh");
    const sheet = await quickAdd(page, locale?.startsWith("es") ?? true ? "gym lun mie vie 19hs" : "gym mon wed fri 7pm");
    await expect(sheet.getByRole("radio", { name: /^(hábito|habit)$/i })).toBeChecked();
    await sheet.getByRole("button", { name: /crear hábito|create habit/i }).click();
    await expect(sheet).toBeHidden();
    // It lands on its first day (the next Mon/Wed/Fri) and a week later it is there again.
    await expect(dayCard(page).getByRole("checkbox", { name: /gym/i })).toBeVisible();
    await page.getByRole("link", { name: /semana siguiente|next week/i }).click();
    await expect(page.getByRole("navigation", { name: /semana|week/i }).getByRole("link", { name: /, 0 (de|of) 1/ })).toHaveCount(3);
  });
});

test.describe("items", () => {
  test.skip(({ isMobile }) => isMobile, "multi-step flows run once, on desktop");

  test("checking a task twice fast ends unchecked, and survives a reload", async ({ page }) => {
    await signedInUser(page, "chk");
    const sheet = await quickAdd(page, "comprar pan hoy");
    await sheet.getByRole("button", { name: /crear tarea|create task/i }).click();
    await expect(sheet).toBeHidden();

    const box = dayCard(page).getByRole("checkbox", { name: /comprar pan/i });
    await box.click();
    await box.click();
    await expect(box).toHaveAttribute("aria-checked", "false");
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(dayCard(page).getByRole("checkbox", { name: /comprar pan/i })).toHaveAttribute("aria-checked", "false");

    await dayCard(page).getByRole("checkbox", { name: /comprar pan/i }).click();
    await expect(dayCard(page).getByText(/1 de 1 hechos|1 of 1 done/)).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(dayCard(page).getByRole("checkbox", { name: /comprar pan/i })).toHaveAttribute("aria-checked", "true");
  });

  test("create, edit and delete an event with the full form", async ({ page }) => {
    await signedInUser(page, "evt");
    await page.goto("/items/new?kind=event");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const axe = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(axe.violations).toEqual([]);

    await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill("Recital");
    await page.locator("main:visible").getByLabel(/^(hora|time)$/i).fill("21:00");
    await page.locator("main:visible").getByLabel(/duración|duration/i).fill("180");
    await page.locator("main:visible").getByLabel(/^(lugar|location)$/i).fill("Anfiteatro");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();

    await expect(dayCard(page).getByText("Recital")).toBeVisible();
    await expect(dayCard(page).getByRole("link", { name: /recital.*3 h.*anfiteatro/i })).toBeVisible();

    await dayCard(page).getByRole("link", { name: /recital/i }).click();
    await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill("Recital Fito");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(dayCard(page).getByText("Recital Fito")).toBeVisible();

    await dayCard(page).getByRole("link", { name: /recital fito/i }).click();
    await page.getByRole("button", { name: /borrar definitivamente|delete for good/i }).click();
    await expect(dayCard(page).getByText(/día libre|free day/i)).toBeVisible();
  });

  test("a weekly task: delete only one occurrence, then edit this and following", async ({ page }) => {
    await signedInUser(page, "rec");
    await page.goto("/items/new");
    await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill("Inyección");
    await page.locator("main:visible").getByLabel(/^(repetición|repeat)$/i).selectOption("weekly");
    await page.locator("main:visible").getByLabel(/cantidad de veces|number of times/i).fill("4");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(dayCard(page).getByText("Inyección")).toBeVisible();

    // Next week, delete just that one. "Hoy" also says "0 de 1" until the next week is on screen.
    await page.getByRole("link", { name: /semana siguiente|next week/i }).click();
    await page.getByRole("navigation", { name: /semana|week/i }).getByRole("link", { name: /^(?!hoy|today).*, 0 (de|of) 1/i }).click();
    await dayCard(page).getByRole("link", { name: /inyección/i }).click();
    await page.getByRole("radio", { name: /solo este|only this/i }).last().check();
    await page.getByRole("button", { name: /borrar definitivamente|delete for good/i }).click();
    await expect(dayCard(page).getByText(/día libre|free day/i)).toBeVisible();

    // The week after still has it; rename it from there on.
    await page.getByRole("link", { name: /semana siguiente|next week/i }).click();
    await page.getByRole("navigation", { name: /semana|week/i }).getByRole("link", { name: /, 0 (de|of) 1/ }).click();
    await dayCard(page).getByRole("link", { name: /inyección/i }).click();
    await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill("Inyección B12");
    await page.getByRole("radio", { name: /este y los siguientes|this and following/i }).first().check();
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(dayCard(page).getByText("Inyección B12")).toBeVisible();

    // The first one keeps its name. Today was kept mounted (hidden) since the
    // start; under load its revalidated payload can take a few seconds.
    await page.getByRole("link", { name: /ir a hoy|go to today/i }).click();
    await expect(dayCard(page).getByText("Inyección", { exact: true })).toBeVisible({ timeout: 15_000 });
  });

  test("a goal with a suggested icon, a habit tied to it, progress when it's done", async ({ page }) => {
    await signedInUser(page, "goal");
    await page.goto("/goals/new");
    await page.locator("main:visible").getByLabel(/^(nombre|name)$/i).fill("Correr una maratón");
    // The icon follows the title: running → footprints.
    await expect(page.getByRole("radio", { name: "footprints" })).toBeChecked();
    await page.locator("main button[type=submit]").click();
    await expect(page.getByRole("heading", { name: "Correr una maratón" }).filter({ visible: true })).toBeVisible();

    await page.goto("/items/new?kind=habit");
    await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill("Salir a correr");
    await page.locator("main:visible").getByLabel(/^(repetición|repeat)$/i).selectOption("daily");
    await page.getByRole("radio", { name: "Correr una maratón" }).check({ force: true });
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();

    await expect(todayHeading(page)).toBeVisible();
    const habit = page.getByRole("checkbox", { name: /salir a correr/i }).filter({ visible: true });
    await habit.check();
    await expect(habit).toBeChecked();
    await page.reload();
    await expect(page.getByText(/100\s?%/).filter({ visible: true }).first()).toBeVisible();
    const axe = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(axe.violations).toEqual([]);
  });
});
