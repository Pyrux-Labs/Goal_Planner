import { z } from "zod";

export const LAUNCH_MODES = ["soon", "live"] as const;
export type LaunchMode = (typeof LAUNCH_MODES)[number];

const schema = z.enum(LAUNCH_MODES);

/**
 * Production serves only the "coming soon" page until v2 is released.
 * Anything that is not explicitly "live" falls back to "soon" so a missing
 * or misspelled variable can never expose an unfinished app.
 */
export function parseLaunchMode(value: string | undefined): LaunchMode {
  const parsed = schema.safeParse(value?.trim().toLowerCase());
  return parsed.success ? parsed.data : "soon";
}
