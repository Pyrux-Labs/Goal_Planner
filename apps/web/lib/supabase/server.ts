import "server-only";
import type { Database } from "@gp/db";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { serverEnv } from "@/lib/env";
import { dbFetch } from "@/lib/telemetry/db-fetch";

/** Supabase client for Server Components, Server Actions and Route Handlers (cookies only, no localStorage). */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(serverEnv.supabaseUrl, serverEnv.supabaseKey, {
    global: { fetch: dbFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components cannot write cookies; proxy.ts refreshes the session.
        }
      },
    },
  });
}

/** The signed-in user id (verified JWT claims), deduplicated per request. */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});
