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
});

const parsed = serverSchema.parse({
  LAUNCH_MODE: process.env.LAUNCH_MODE,
  SENTRY_DSN: process.env.SENTRY_DSN || undefined,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  AUTH_GOOGLE: process.env.AUTH_GOOGLE || undefined,
  AUTH_APPLE: process.env.AUTH_APPLE || undefined,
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
} as const;
