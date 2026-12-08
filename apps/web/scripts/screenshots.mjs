// Real screenshots of the seeded accounts for the landing and README, in Spanish and English.
// gino@dev.local is the Spanish account, demo@dev.local the English one (supabase/seed.sql).
// Usage: pnpm db:reset && pnpm build && LAUNCH_MODE=live pnpm start -p 3311 & node scripts/screenshots.mjs http://localhost:3311 public/landing
// Writes public/landing/{es,en}/<name>.webp (PNG → WebP with ImageMagick, `magick` on PATH).
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { chromium, devices } from "@playwright/test";

const [base = "http://localhost:3311", out = "public/landing"] = process.argv.slice(2);
const ACCOUNTS = {
  es: { email: "gino@dev.local", locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires" },
  en: { email: "demo@dev.local", locale: "en-US", timezoneId: "America/New_York" },
};
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

// Without this, headless Linux Chromium hints Manrope at small sizes and squeezes word spaces.
const browser = await chromium.launch({ args: ["--font-render-hinting=none"] });

async function session(lang, device) {
  const { email, locale, timezoneId } = ACCOUNTS[lang];
  const context = await browser.newContext({ ...device, locale, timezoneId, colorScheme: "dark" });
  await context.addCookies([{ name: "NEXT_LOCALE", value: lang, url: base }]);
  await context.addInitScript(() => localStorage.setItem("theme", "dark"));
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/contraseña|password/i).fill("password123");
  await page.locator("main button[type=submit]").click();
  await page.waitForURL(`${base}/`);
  return page;
}

async function shoot(page, path, file) {
  await page.goto(`${base}${path}`);
  await page.waitForLoadState("networkidle");
  // Let entrance animations settle.
  await page.waitForTimeout(800);
  const png = `${file}.png`;
  await page.screenshot({ path: png });
  execFileSync("magick", [png, "-quality", "82", `${file}.webp`]);
  rmSync(png);
}

for (const lang of Object.keys(ACCOUNTS)) {
  const dir = `${out}/${lang}`;
  mkdirSync(dir, { recursive: true });

  const desktop = await session(lang, DESKTOP);
  await shoot(desktop, "/", `${dir}/today-desktop`);
  await shoot(desktop, "/calendar", `${dir}/calendar-desktop`);
  await shoot(desktop, "/stats", `${dir}/stats-desktop`);
  await desktop.context().close();

  const phone = await session(lang, devices["Pixel 7"]);
  await shoot(phone, "/", `${dir}/today-phone`);
  await shoot(phone, "/goals", `${dir}/goals-phone`);
  await phone.context().close();
}

await browser.close();
