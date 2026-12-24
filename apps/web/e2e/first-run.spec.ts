import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, readCode, todayHeading, uniqueEmail } from "./support";

/** A brand-new person: sign up, confirm the code, go through onboarding and land on Today (never a 404). */
test.describe("first run", () => {
  async function signUp(page: Page) {
    const email = uniqueEmail("first");
    await page.goto("/signup");
    await page.getByLabel(/^email$/i).fill(email);
    await page.getByLabel(/^(contraseña|password)$/i).fill(PASSWORD);
    await page.locator("main button[type=submit]").click();
    await expect(page).toHaveURL(/\/verify\?email=/);
    await page.getByLabel(/código|code/i).fill(await readCode(email));
    await page.locator("main button[type=submit]").first().click();
    await expect(page).toHaveURL(/\/onboarding\/welcome$/);
  }

  test("full onboarding: slides, profile, a goal, two habits, Today", async ({ page }) => {
    await signUp(page);
    for (let i = 0; i < 2; i++) await page.getByRole("button", { name: /siguiente|next/i }).click();
    await page.getByRole("link", { name: /arrancar|start/i }).click();

    await page.getByLabel(/usuario|username/i).fill(`f${String(Date.now()).slice(-9)}`);
    await page.locator("main button[type=submit]").click();

    await expect(page).toHaveURL(/\/onboarding\/goal$/);
    await page.getByRole("textbox").first().fill("Leer 12 libros");
    await expect(page.getByRole("radio", { name: "book open" })).toBeChecked();
    await page.locator("main button[type=submit]").last().click();

    await expect(page).toHaveURL(/\/onboarding\/habits\?goal=/);
    await page.getByRole("textbox").first().fill("Leer 20 minutos");
    await page.getByRole("button", { name: /agregar otro|add another/i }).click();
    await page.getByRole("textbox").nth(1).fill("Anotar lo que leí");
    await page.locator("main button[type=submit]").last().click();

    await expect(page).toHaveURL(/\/onboarding\/done$/);
    await expect(page.getByText(/1 objetivo y 2 hábitos|1 goal and 2 habits/i)).toBeVisible();
    await page.getByRole("button", { name: /ir a hoy|go to today/i }).click();

    await expect(todayHeading(page)).toBeVisible();
    await expect(page.getByText("Leer 20 minutos").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText(/no existe|not found|\b404\b/i)).toHaveCount(0);

    // Done means done: onboarding sends you home now.
    await page.goto("/onboarding/goal");
    await expect(todayHeading(page)).toBeVisible();
  });

  test("skipping the goal and the habits still lands on Today", async ({ page }) => {
    await signUp(page);
    await page.goto("/onboarding/goal");
    // The profile can't be skipped.
    await expect(page).toHaveURL(/\/onboarding\/profile$/);
    await page.getByLabel(/usuario|username/i).fill(`s${String(Date.now()).slice(-9)}`);
    await page.locator("main button[type=submit]").click();
    await expect(page).toHaveURL(/\/onboarding\/goal$/);
    await page.getByRole("link", { name: /saltear por ahora|skip for now/i }).click();
    await expect(page).toHaveURL(/\/onboarding\/habits$/);
    await page.getByRole("link", { name: /saltear por ahora|skip for now/i }).click();
    await expect(page).toHaveURL(/\/onboarding\/done$/);
    await page.getByRole("button", { name: /ir a hoy|go to today/i }).click();
    await expect(todayHeading(page)).toBeVisible();
  });

  test("quick add asks for the title once", async ({ page }) => {
    await signUp(page);
    await page.goto("/onboarding/profile");
    await page.getByLabel(/usuario|username/i).fill(`q${String(Date.now()).slice(-9)}`);
    await page.locator("main button[type=submit]").click();
    await expect(page).toHaveURL(/\/onboarding\/goal$/);
    await page.goto("/onboarding/done");
    await page.getByRole("button", { name: /ir a hoy|go to today/i }).click();
    await expect(todayHeading(page)).toBeVisible();

    await page.getByRole("button", { name: /^(nuevo|new)/i }).filter({ visible: true }).first().click();
    const dialog = page.getByRole("dialog");
    // A single place to type: no separate "title" field.
    await expect(dialog.locator("input:not([type]), input[type=text], textarea")).toHaveCount(1);
    await dialog.getByRole("textbox", { name: /escribí|type what/i }).fill("Comprar pan mañana");
    await expect(dialog.getByText("Comprar pan", { exact: true })).toBeVisible();
  });
});

test.describe("language", () => {
  test("switch from the landing and it sticks", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("radio", { name: "English" }).filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/one goal for the year/i);
    await page.getByRole("radio", { name: "Español" }).filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/un objetivo para el año/i);
  });
});
