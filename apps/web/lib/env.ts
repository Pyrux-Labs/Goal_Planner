import { parseLaunchMode } from "@gp/core";
import { z } from "zod";

/**
 * Server-only environment, validated once at module load. A missing required
 * variable fails the build instead of surfacing as a runtime bug.
 */
const serverSchema = z.object({
  LAUNCH_MODE: z.string().optional(),
  SENTRY_DSN: z.url().optional(),
});

const parsed = serverSchema.parse({
  LAUNCH_MODE: process.env.LAUNCH_MODE,
  SENTRY_DSN: process.env.SENTRY_DSN || undefined,
});

export const serverEnv = {
  launchMode: parseLaunchMode(parsed.LAUNCH_MODE),
  sentryDsn: parsed.SENTRY_DSN,
} as const;
