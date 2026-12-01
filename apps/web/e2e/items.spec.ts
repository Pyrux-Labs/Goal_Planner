import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signedInUser } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

async function quickAdd(page: Page, text: string) {
  await page.getByRole("button", { name: /agregar|add/i }).first().click();
  const sheet = page.getByRole("dialog", { name: /agregar|add/i });
  await sheet.getByRole("textbox", { name: /escribí|type what/i }).fill(text);
  return sheet;
}

const dayCard = (page: Page) => page.getByRole("article");

test.describe("quick add", () => {
  test("parses, previews and creates an event on the right day", async ({ page, locale }) => {
    await signedInUser(page, "qa");
    const es = locale?.startsWith("es") ?? true;
    const sheet = await quickAdd(page, es ? "Dentista pasado mañana a las 10" : "Dentista the day after tomorrow at 10am");
    await expect(sheet.getByRole("combobox", { name: /tipo|type/i })).toHaveValue("event");
    await expect(sheet.getByRole("textbox", { name: /^(título|title)$/i })).toHaveValue("Dentista");
    await expect(sheet.getByLabel(/^(hora|time)$/i)).toHaveValue("10:00");
    await sheet.getByRole("button", { name: /crear evento|create event/i }).click();

    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\?d=\d{4}-\d{2}-\d{2}$/);
    await expect(dayCard(page).getByText("Dentista")).toBeVisible();
    await expect(dayCard(page).getByText("10:00")).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a habit from a phrase repeats on its weekdays", async ({ page, locale }) => {
    await signedInUser(page, "qh");
    const sheet = await quickAdd(page, locale?.startsWith("es") ?? true ? "gym lun mie vie 19hs" : "gym mon wed fri 7pm");
    await expect(sheet.getByRole("combobox", { name: /tipo|type/i })).toHaveValue("habit");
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

    await page.getByLabel(/^(título|title)$/i).fill("Recital");
    await page.getByLabel(/^(hora|time)$/i).fill("21:00");
    await page.getByLabel(/duración|duration/i).fill("180");
    await page.getByLabel(/^(lugar|location)$/i).fill("Anfiteatro");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();

    await expect(dayCard(page).getByText("Recital")).toBeVisible();
    await expect(dayCard(page).getByText(/Anfiteatro · 3 h/)).toBeVisible();

    await dayCard(page).getByRole("link", { name: /recital/i }).click();
    await page.getByLabel(/^(título|title)$/i).fill("Recital Fito");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(dayCard(page).getByText("Recital Fito")).toBeVisible();

    await dayCard(page).getByRole("link", { name: /recital fito/i }).click();
    await page.getByRole("button", { name: /borrar definitivamente|delete for good/i }).click();
    await expect(dayCard(page).getByText(/día libre|free day/i)).toBeVisible();
  });

  test("a weekly task: delete only one occurrence, then edit this and following", async ({ page }) => {
    await signedInUser(page, "rec");
    await page.goto("/items/new");
    await page.getByLabel(/^(título|title)$/i).fill("Inyección");
    await page.getByLabel(/^(repetición|repeat)$/i).selectOption("weekly");
    await page.getByLabel(/cantidad de veces|number of times/i).fill("4");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(dayCard(page).getByText("Inyección")).toBeVisible();

    // Next week, delete just that one.
    await page.getByRole("link", { name: /semana siguiente|next week/i }).click();
    await page.getByRole("navigation", { name: /semana|week/i }).getByRole("link", { name: /, 0 (de|of) 1/ }).click();
    await dayCard(page).getByRole("link", { name: /inyección/i }).click();
    await page.getByRole("radio", { name: /solo este|only this/i }).last().check();
    await page.getByRole("button", { name: /borrar definitivamente|delete for good/i }).click();
    await expect(dayCard(page).getByText(/día libre|free day/i)).toBeVisible();

    // The week after still has it; rename it from there on.
    await page.getByRole("link", { name: /semana siguiente|next week/i }).click();
    await page.getByRole("navigation", { name: /semana|week/i }).getByRole("link", { name: /, 0 (de|of) 1/ }).click();
    await dayCard(page).getByRole("link", { name: /inyección/i }).click();
    await page.getByLabel(/^(título|title)$/i).fill("Inyección B12");
    await page.getByRole("radio", { name: /este y los siguientes|this and following/i }).first().check();
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(dayCard(page).getByText("Inyección B12")).toBeVisible();

    // The first one keeps its name. Today was kept mounted (hidden) since the
    // start; under load its revalidated payload can take a few seconds.
    await page.getByRole("link", { name: /ir a hoy|go to today/i }).click();
    await expect(dayCard(page).getByText("Inyección", { exact: true })).toBeVisible({ timeout: 15_000 });
  });

  test("a measurable habit and a goal that tracks it", async ({ page }) => {
    await signedInUser(page, "val");
    await page.goto("/items/new?kind=habit");
    await page.getByLabel(/^(título|title)$/i).fill("Peso");
    await page.getByLabel(/cómo se mide|how it's measured/i).selectOption("value");
    await page.getByLabel(/objetivo diario|daily target/i).selectOption("lte");
    await page.getByLabel(/^(valor|value)$/i).fill("85");
    await page.getByLabel(/^(unidad|unit)$/i).fill("kg");
    await page.getByLabel(/^(repetición|repeat)$/i).selectOption("daily");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();

    await dayCard(page).getByRole("button", { name: /valor de "peso"|value for "peso"/i }).click();
    await dayCard(page).getByRole("textbox", { name: /peso/i }).fill("84,5");
    await dayCard(page).getByRole("button", { name: /^(guardar|save)$/i }).click();
    await expect(dayCard(page).getByText(/84[,.]5 kg/)).toBeVisible();
    await expect(dayCard(page).getByText(/1 de 1 hechos|1 of 1 done/)).toBeVisible();

    await page.getByRole("link", { name: /^goals$/i }).first().click();
    await expect(page.getByText(/todavía no tenés goals|no goals yet/i)).toBeVisible();
    await page.getByRole("link", { name: /nuevo goal|new goal/i }).click();
    await page.getByLabel(/^(nombre|name)$/i).fill("Bajar a 80 kg");
    await page.getByLabel(/hábito medible|measurable habit/i).selectOption({ label: "Peso (kg)" });
    await page.getByLabel(/^(meta|target)$/i).fill("80");
    await page.getByRole("button", { name: /^(guardar|save)$/i }).click();

    await expect(page.getByText("Bajar a 80 kg")).toBeVisible();
    await expect(page.getByText(/ahora 84[,.]5 kg|now 84[,.]5 kg/i)).toBeVisible();
    const axe = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
    expect(axe.violations).toEqual([]);

    await page.getByRole("link", { name: /bajar a 80 kg/i }).click();
    await page.getByRole("button", { name: /borrar goal|delete goal/i }).click();
    await expect(page.getByText(/todavía no tenés goals|no goals yet/i)).toBeVisible();
  });
});
