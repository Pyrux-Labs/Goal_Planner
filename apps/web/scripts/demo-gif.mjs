// README demo GIF: check off, quick add, month and stats on a phone. Run after scripts/screenshots.mjs
// (same server and seeded account). Usage: node scripts/demo-gif.mjs http://localhost:3311 ../../docs/img/demo.gif
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, devices } from "@playwright/test";

const [base = "http://localhost:3311", out = "../../docs/img/demo.gif"] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), "gp-demo-"));
const browser = await chromium.launch({ args: ["--font-render-hinting=none"] });
const context = await browser.newContext({
  ...devices["Pixel 7"],
  locale: "es-AR",
  timezoneId: "America/Argentina/Buenos_Aires",
  recordVideo: { dir, size: { width: 412, height: 839 } },
});
const page = await context.newPage();
const videoStart = Date.now();
await page.goto(`${base}/login`);
await page.getByLabel(/^email$/i).fill("gino@dev.local");
await page.getByLabel(/contraseña/i).fill("password123");
await page.locator("main button[type=submit]").click();
await page.waitForURL(`${base}/`);
await page.waitForTimeout(1200);
const startedAt = Date.now();

const day = page.locator("main:visible");
await day.getByRole("checkbox", { name: /salir a correr/i }).click();
await page.waitForTimeout(900);

await page.getByRole("button", { name: /^nuevo/i }).filter({ visible: true }).first().click();
const sheet = page.getByRole("dialog", { name: /agregar/i });
await sheet.getByRole("textbox", { name: /escribí/i }).pressSequentially("Cumple de Juli el domingo a las 20", { delay: 55 });
await page.waitForTimeout(1300);
await sheet.getByRole("button", { name: /crear evento/i }).click();
await page.waitForTimeout(1500);

await page.getByRole("link", { name: /^calendario$/i }).filter({ visible: true }).click();
await page.waitForTimeout(1800);
await page.getByRole("link", { name: /^(estadísticas|stats)$/i }).filter({ visible: true }).click();
await page.waitForTimeout(1000);
await page.mouse.wheel(0, 500);
await page.waitForTimeout(1600);

const skip = ((startedAt - videoStart) / 1000).toFixed(2);
await context.close();
await browser.close();

const video = join(dir, readdirSync(dir).find((f) => f.endsWith(".webm")));
// Cut the login, 10 fps, 320 px wide, palette for a small GIF.
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(Math.max(0, Number(skip))), "-i", video,
  "-vf", "fps=10,scale=320:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
  out]);
rmSync(dir, { recursive: true, force: true });
console.log(`wrote ${out}`);
