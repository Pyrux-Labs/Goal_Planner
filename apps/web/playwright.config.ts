import { defineConfig, devices } from "@playwright/test";

// Local Supabase URL/keys for the helpers in e2e/support.ts (CI exports them instead).
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local (CI)
}

const PORT = Number(process.env.E2E_PORT ?? 3210);
export const E2E_MP_SECRET = "e2e-mercadopago-webhook-secret";
export const E2E_POLAR_SECRET = "e2e-polar-webhook-secret";
export const E2E_MP_PORT = 54699;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop-ar", use: { ...devices["Desktop Chrome"], timezoneId: "America/Argentina/Buenos_Aires", locale: "es-AR" } },
    { name: "iphone-madrid", use: { ...devices["iPhone 15"], timezoneId: "Europe/Madrid", locale: "es-ES" } },
    { name: "pixel-auckland", use: { ...devices["Pixel 7"], timezoneId: "Pacific/Auckland", locale: "en-NZ" } },
  ],
  ...(process.env.E2E_BASE_URL
    ? {}
    : {
        webServer: {
          command: `pnpm start -p ${PORT}`,
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          // A low API limit so the 429 test is quick (each test uses its own token bucket).
          env: {
            LAUNCH_MODE: process.env.LAUNCH_MODE ?? "live",
            API_RATE_LIMIT_PER_MINUTE: "40",
            // Test-only payment credentials; MP's API is a mock started by e2e/payments.spec.ts.
            MP_ACCESS_TOKEN: "e2e-mp-token",
            MP_WEBHOOK_SECRET: E2E_MP_SECRET,
            MP_API_URL: `http://127.0.0.1:${String(E2E_MP_PORT)}`,
            POLAR_WEBHOOK_SECRET: E2E_POLAR_SECRET,
          },
        },
      }),
});
