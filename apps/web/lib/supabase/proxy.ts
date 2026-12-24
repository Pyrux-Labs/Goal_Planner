import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { isSessionOver } from "@/lib/supabase/session";
import { dbFetch } from "@/lib/telemetry/db-fetch";

/**
 * Refreshes the session for this request. Updated cookies are written into
 * the request (so Server Components see them) and returned so the proxy can
 * set them on the response.
 */
export async function refreshSession(request: NextRequest, url: string, key: string) {
  const pending: { name: string; value: string; options: object }[] = [];
  const supabase = createServerClient(url, key, {
    global: { fetch: dbFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value, options } of toSet) {
          request.cookies.set(name, value);
          pending.push({ name, value, options });
        }
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  return {
    userId: data?.claims.sub ?? null,
    cookies: pending,
    /** Asks the server whether the session still exists and, if it doesn't, forgets its cookie. */
    forgetIfOver: async () => {
      const { error } = await supabase.auth.getUser();
      if (!error || !isSessionOver(error)) return false;
      await supabase.auth.signOut({ scope: "local" });
      return true;
    },
  };
}
