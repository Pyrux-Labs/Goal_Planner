import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test, type Browser, type Page } from "@playwright/test";
import { onboardedUser } from "./support";

// Two signed-in users and several server round trips each: give CI some room.
const expect = baseExpect.configure({ timeout: 10_000 });
const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

test.skip(({ isMobile }) => isMobile, "two-user flows run once, on desktop");

async function secondUser(browser: Browser, tag: string) {
  const { baseURL } = test.info().project.use;
  const context = await browser.newContext({
    ...(baseURL ? { baseURL } : {}),
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
  });
  const page = await context.newPage();
  return { page, ...(await onboardedUser(page, tag)) };
}

async function dailyHabit(page: Page, title: string, visibility: "friends" | "members" | "private") {
  await page.goto("/items/new?kind=habit");
  await page.locator("main:visible").getByLabel(/^(título|title)$/i).fill(title);
  await page.locator("main:visible").getByLabel(/^(repetición|repeat)$/i).selectOption("daily");
  await page.locator("main:visible").getByLabel(/quién lo ve|who sees it/i).selectOption(visibility);
  await page.getByRole("button", { name: /^(guardar|save)$/i }).click();
  await expect(page.locator("main:visible").getByRole("checkbox", { name: new RegExp(title, "i") })).toBeVisible();
}

const axe = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
  expect(results.violations).toEqual([]);
};

test("friends share a habit: ranking, feed, kudos, then a block hides everything", async ({ page, browser }) => {
  const ana = await onboardedUser(page, "sana");
  const beto = await secondUser(browser, "sbeto");

  await page.goto(`/friends?q=${beto.username}`);
  await page.getByRole("button", { name: /^(agregar|add)$/i }).click();
  await expect(page.getByRole("button", { name: /cancelar la solicitud|cancel the request/i }).filter({ visible: true })).toBeVisible();

  await beto.page.goto("/friends");
  await beto.page.getByRole("button", { name: /^aceptar$/i }).click();
  await expect(beto.page.getByRole("region", { name: /tus amigos/i }).getByText(new RegExp(ana.username))).toBeVisible();

  await dailyHabit(page, "Correr", "friends");
  await page.getByRole("link", { name: /(editar|edit) "correr"/i }).click();
  await page.getByRole("link", { name: /^(personas|people)$/i }).click();
  await page.getByRole("button", { name: /^(sumar|add)$/i }).click();
  await expect(page.getByRole("heading", { name: /ranking/i })).toBeVisible();
  await axe(page);

  // Beto now has it in Today and checks it off.
  await beto.page.goto("/");
  const box = beto.page.locator("main:visible").getByRole("checkbox", { name: /correr/i });
  await box.click();
  await expect(box).toHaveAttribute("aria-checked", "true");
  await beto.page.waitForLoadState("networkidle");

  await page.reload();
  await expect(page.getByRole("list").filter({ hasText: beto.username }).getByRole("listitem").first()).toContainText(beto.username);
  await expect(page.getByText(/racha del grupo|group streak/i).filter({ visible: true })).toBeVisible();

  await page.goto("/friends");
  // Next keeps the previous route mounted but hidden: only look at the visible one.
  await expect(page.getByText(/cumplió correr|did correr/i).filter({ visible: true })).toBeVisible();
  const kudos = page.getByRole("button", { name: /aplaudir|kudos to/i }).filter({ visible: true });
  await expect(kudos).toHaveAttribute("aria-pressed", "false");
  await kudos.click();
  await expect(kudos).toHaveAttribute("aria-pressed", "true");
  await axe(page);

  // Beto sees Ana's profile with what she shares with friends.
  await beto.page.goto(`/u/${ana.username}`);
  await expect(beto.page.getByRole("region", { name: /lo que comparte/i }).getByText("Correr")).toBeVisible();
  await beto.page.getByRole("button", { name: /^bloquear$/i }).click();
  await expect(beto.page).toHaveURL(/\/friends$/);

  // Blocked: Ana can't find him, his profile is gone, and so is the shared habit.
  // (The (app) loading boundary streams first, so the status stays 200: check the page.)
  await page.goto(`/u/${beto.username}`);
  await expect(page.getByRole("heading", { level: 1, name: /no existe|doesn't exist/i })).toBeVisible();
  await page.goto(`/friends?q=${beto.username}`);
  await expect(page.getByText(/no encontramos|nobody with/i).filter({ visible: true })).toBeVisible();
  await beto.page.goto("/");
  await expect(beto.page.locator("main:visible").getByRole("checkbox", { name: /correr/i })).toHaveCount(0);
});

test("an invite link adds someone to a shared habit", async ({ page, browser }) => {
  await onboardedUser(page, "sinv");
  await dailyHabit(page, "Meditar", "members");
  await page.getByRole("link", { name: /(editar|edit) "meditar"/i }).click();
  await page.getByRole("link", { name: /^(personas|people)$/i }).click();
  await page.getByRole("button", { name: /invitar con un link|invite with a link/i }).click();
  const url = await page.locator("main:visible").getByLabel(/link listo|link ready/i).inputValue();
  expect(url).toMatch(/\/invite\/[\w-]{24}$/);

  const caro = await secondUser(browser, "scaro");
  await caro.page.goto(new URL(url).pathname);
  await expect(caro.page.getByRole("heading", { name: /te invita a "meditar"/i })).toBeVisible();
  await axe(caro.page);
  await caro.page.getByRole("button", { name: /^aceptar$/i }).click();
  await expect(caro.page).toHaveURL(/\/items\/[0-9a-f-]{36}\/people$/);
  await expect(caro.page.getByRole("region", { name: /^personas$/i }).getByRole("listitem")).toHaveCount(2);
  await expect(caro.page.getByRole("button", { name: /activados/i })).toHaveAttribute("aria-pressed", "true");
});
