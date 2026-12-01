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
  // Server-only key for jobs and token-authenticated routes (reminders, .ics feed).
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  // Web push: reminders stay off until both VAPID keys exist.
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(40).optional(),
  VAPID_PRIVATE_KEY: z.string().min(20).optional(),
  VAPID_SUBJECT: z.string().startsWith("mailto:").or(z.url()).default("https://www.goalplanner.com.ar"),
  CRON_SECRET: z.string().min(32).optional(),
  // Requests per minute per API token / AI client.
  API_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
});

const parsed = serverSchema.parse({
  LAUNCH_MODE: process.env.LAUNCH_MODE,
  SENTRY_DSN: process.env.SENTRY_DSN || undefined,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  AUTH_GOOGLE: process.env.AUTH_GOOGLE || undefined,
  AUTH_APPLE: process.env.AUTH_APPLE || undefined,
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || undefined,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || undefined,
  CRON_SECRET: process.env.CRON_SECRET || undefined,
  API_RATE_LIMIT_PER_MINUTE: process.env.API_RATE_LIMIT_PER_MINUTE || undefined,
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
  authGoogle: parsed.AUTH_GOOGLE,
  authApple: parsed.AUTH_APPLE,
  supabaseSecretKey: parsed.SUPABASE_SECRET_KEY,
  vapid:
    parsed.NEXT_PUBLIC_VAPID_PUBLIC_KEY && parsed.VAPID_PRIVATE_KEY
      ? { publicKey: parsed.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: parsed.VAPID_PRIVATE_KEY, subject: parsed.VAPID_SUBJECT }
      : null,
  cronSecret: parsed.CRON_SECRET,
  apiRateLimit: parsed.API_RATE_LIMIT_PER_MINUTE,
} as const;
