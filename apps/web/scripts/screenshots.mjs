// Real screenshots of the seeded dev account for the landing and README.
// Seeds demo habits/events through the REST API (idempotent), then shoots.
// Usage: pnpm db:reset && pnpm build && LAUNCH_MODE=live API_RATE_LIMIT_PER_MINUTE=100000 pnpm start -p 3311 & node scripts/screenshots.mjs http://localhost:3311 public/landing
// (then: magick <file>.png -quality 82 <file>.webp)
import { chromium, devices } from "@playwright/test";

const [base = "http://localhost:3311", out = "public/landing"] = process.argv.slice(2);
const browser = await chromium.launch();

async function session(device, theme) {
  const context = await browser.newContext({ ...device, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires", colorScheme: theme });
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel(/^email$/i).fill("gino@dev.local");
  await page.getByLabel(/contraseña/i).fill("password123");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(`${base}/`);
  await page.evaluate((t) => localStorage.setItem("theme", t), theme);
  return page;
}

// Demo data through the public REST API (personal token from Settings → Connections).
async function seedDemo(page) {
  await page.goto(`${base}/settings/connections`);
  await page.getByLabel(/^nombre$/i).fill("Screenshots");
  await page.getByLabel(/^acceso$/i).selectOption("read_write");
  await page.getByRole("button", { name: /crear token/i }).click();
  const token = await page.getByLabel(/creado/i).inputValue();
  const api = async (method, path, body) => {
    const res = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    return res.json();
  };
  const found = await api("GET", "/search?q=Meditar");
  if (found.items.length > 0) return;

  const iso = (d) => d.toISOString().slice(0, 10);
  const today = new Date();
  const ago = (n) => iso(new Date(today.getTime() - n * 86_400_000));
  const start = ago(90);
  const habits = [
    { kind: "habit", title: "Gym", dtstart: `${start}T07:00`, duration_minutes: 60, rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR", visibility: "friends" },
    { kind: "habit", title: "Leer 20 minutos", dtstart: start, rrule: "FREQ=DAILY" },
    { kind: "habit", title: "Agua", dtstart: start, rrule: "FREQ=DAILY", measure: "value", unit: "vasos", daily_target: 8 },
    { kind: "habit", title: "Meditar", dtstart: `${start}T08:00`, duration_minutes: 15, rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
  ];
  for (const item of habits) await api("POST", "/items", { item });
  for (const text of ["Dentista el jueves a las 10", "Cena con Ana el viernes a las 21", "Pagar el alquiler hoy", "Llamar al banco mañana a las 11", "Partido de fútbol el sábado a las 18"]) {
    await api("POST", "/items", { text });
  }
  // About 80% of the past done, in a stable pattern.
  for (const [from, to] of [[ago(90), ago(31)], [ago(30), ago(1)]]) {
    const agenda = await api("GET", `/agenda?from=${from}&to=${to}`);
    for (const day of agenda.days) {
      for (const [i, it] of day.items.entries()) {
        if (!it.recurring || (day.date.charCodeAt(9) + i) % 5 === 0) continue;
        if (it.unit === "vasos") await api("POST", "/entries/value", { item_id: it.item_id, occurrence: it.occurrence, value: 6 + ((day.date.charCodeAt(9) + i) % 4) });
        else await api("POST", "/entries/complete", { item_id: it.item_id, occurrence: it.occurrence });
      }
    }
  }
  // Today: a couple already done.
  const now = await api("GET", `/agenda?from=${iso(today)}&to=${iso(today)}`);
  for (const it of now.days[0].items.filter((x) => x.title === "Leer 20 minutos" || x.title === "Meditar")) {
    await api("POST", "/entries/complete", { item_id: it.item_id, occurrence: it.occurrence });
  }
}

const phone = await session(devices["Pixel 7"], "dark");
await seedDemo(phone);
for (const [name, path] of [
  ["today", "/"],
  // Last month: a full month of history reads better than a day-old one.
  ["stats", `/stats?m=${new Date(Date.now() - 15 * 86_400_000).toISOString().slice(0, 7)}`],
  ["goals", "/goals"],
]) {
  await phone.goto(`${base}${path}`);
  await phone.waitForLoadState("networkidle");
  await phone.screenshot({ path: `${out}/${name}.png` });
}

const desktop = await session({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }, "dark");
await desktop.goto(`${base}/calendar`);
await desktop.waitForLoadState("networkidle");
await desktop.screenshot({ path: `${out}/month-desktop.png` });
// The week grid is a desktop/tablet view (phones get the day card).
await desktop.goto(`${base}/calendar?view=week`);
await desktop.waitForLoadState("networkidle");
await desktop.screenshot({ path: `${out}/week-desktop.png` });

await browser.close();
