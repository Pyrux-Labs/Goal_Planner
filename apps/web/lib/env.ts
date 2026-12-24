import { parseLaunchMode } from "@gp/core";
import { z } from "zod";

/**
 * Server-only environment, validated once at module load. A missing required
 * variable fails the build instead of surfacing as a runtime bug.
 */
const flag = z
  .enum(["0", "1", "true", "false"])
  .optional()
  .transform((v) => v === "1" || v === "true");

const serverSchema = z.object({
  LAUNCH_MODE: z.string().optional(),
  SENTRY_DSN: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20).optional(),
  // OAuth providers stay off until their credentials exist (see docs/PLAN-v2.md).
  AUTH_GOOGLE: flag,
  AUTH_APPLE: flag,
  // Web OAuth client id for Google Identity Services (public; sign-in stays on our domain).
  NEXT_PUBLIC_GOOGLE_CLIENT_ID: z.string().endsWith(".apps.googleusercontent.com").optional(),
  // Server-only key for jobs and token-authenticated routes (reminders, .ics feed).
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  // Web push: reminders stay off until both VAPID keys exist.
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(40).optional(),
  VAPID_PRIVATE_KEY: z.string().min(20).optional(),
  VAPID_SUBJECT: z.string().startsWith("mailto:").or(z.url()).default("https://www.goalplanner.com.ar"),
  CRON_SECRET: z.string().min(32).optional(),
  // Native push (Expo). The token is only needed if "enhanced security" is on in Expo.
  EXPO_PUSH_URL: z.url().default("https://exp.host/--/api/v2/push/send"),
  EXPO_ACCESS_TOKEN: z.string().min(20).optional(),
  // Requests per minute per API token / AI client.
  API_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
  // Payments (F10): each provider shows up only when its credentials exist.
  MP_ACCESS_TOKEN: z.string().min(10).optional(),
  MP_WEBHOOK_SECRET: z.string().min(10).optional(),
  MP_API_URL: z.url().default("https://api.mercadopago.com"),
  POLAR_ACCESS_TOKEN: z.string().min(10).optional(),
  POLAR_WEBHOOK_SECRET: z.string().min(10).optional(),
  POLAR_PRODUCT_ID: z.string().min(10).optional(),
  POLAR_API_URL: z.url().default("https://sandbox-api.polar.sh"),
});

const parsed = serverSchema.parse({
  LAUNCH_MODE: process.env.LAUNCH_MODE,
  // Vercel's integration only creates the public one; both name the same project.
  SENTRY_DSN: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN || undefined,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  AUTH_GOOGLE: process.env.AUTH_GOOGLE || undefined,
  AUTH_APPLE: process.env.AUTH_APPLE || undefined,
  NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || undefined,
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || undefined,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || undefined,
  CRON_SECRET: process.env.CRON_SECRET || undefined,
  EXPO_PUSH_URL: process.env.EXPO_PUSH_URL || undefined,
  EXPO_ACCESS_TOKEN: process.env.EXPO_ACCESS_TOKEN || undefined,
  API_RATE_LIMIT_PER_MINUTE: process.env.API_RATE_LIMIT_PER_MINUTE || undefined,
  MP_ACCESS_TOKEN: process.env.MP_ACCESS_TOKEN || undefined,
  MP_WEBHOOK_SECRET: process.env.MP_WEBHOOK_SECRET || undefined,
  MP_API_URL: process.env.MP_API_URL || undefined,
  POLAR_ACCESS_TOKEN: process.env.POLAR_ACCESS_TOKEN || undefined,
  POLAR_WEBHOOK_SECRET: process.env.POLAR_WEBHOOK_SECRET || undefined,
  POLAR_PRODUCT_ID: process.env.POLAR_PRODUCT_ID || undefined,
  POLAR_API_URL: process.env.POLAR_API_URL || undefined,
});

const launchMode = parseLaunchMode(parsed.LAUNCH_MODE);

// The live app cannot run without a database; "soon" (production today) can.
if (launchMode === "live" && process.env.NEXT_PHASE !== "phase-production-build") {
  if (!parsed.NEXT_PUBLIC_SUPABASE_URL || !parsed.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("LAUNCH_MODE=live needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
}

export const serverEnv = {
  launchMode,
  sentryDsn: parsed.SENTRY_DSN,
  supabaseUrl: parsed.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey: parsed.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  /** Google sign-in needs the flag and the web client id. */
  googleClientId: parsed.AUTH_GOOGLE ? (parsed.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? null) : null,
  authApple: parsed.AUTH_APPLE,
  supabaseSecretKey: parsed.SUPABASE_SECRET_KEY,
  vapid:
    parsed.NEXT_PUBLIC_VAPID_PUBLIC_KEY && parsed.VAPID_PRIVATE_KEY
      ? { publicKey: parsed.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: parsed.VAPID_PRIVATE_KEY, subject: parsed.VAPID_SUBJECT }
      : null,
  cronSecret: parsed.CRON_SECRET,
  expoPush: { url: parsed.EXPO_PUSH_URL, accessToken: parsed.EXPO_ACCESS_TOKEN ?? null },
  apiRateLimit: parsed.API_RATE_LIMIT_PER_MINUTE,
  // Webhooks verify with the secret; checkout also needs the token (and Polar's product).
  mercadopago: parsed.MP_WEBHOOK_SECRET
    ? { accessToken: parsed.MP_ACCESS_TOKEN ?? null, webhookSecret: parsed.MP_WEBHOOK_SECRET, apiUrl: parsed.MP_API_URL }
    : null,
  polar: parsed.POLAR_WEBHOOK_SECRET
    ? {
        accessToken: parsed.POLAR_ACCESS_TOKEN ?? null,
        webhookSecret: parsed.POLAR_WEBHOOK_SECRET,
        productId: parsed.POLAR_PRODUCT_ID ?? null,
        apiUrl: parsed.POLAR_API_URL,
      }
    : null,
} as const;
