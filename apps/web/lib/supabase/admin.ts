import "server-only";
import type { Database } from "@gp/db";
import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import { dbFetch } from "@/lib/telemetry/db-fetch";

/**
 * Bypasses RLS. Only for routes that authenticate by other means (the cron
 * secret, a hashed feed token) and always filter by the user they resolved.
 */
export function createAdminClient() {
  if (!serverEnv.supabaseSecretKey) return null;
  return createClient<Database>(serverEnv.supabaseUrl, serverEnv.supabaseSecretKey, {
    global: { fetch: dbFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
