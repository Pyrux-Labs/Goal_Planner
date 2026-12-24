import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { currentUserId, isSessionOver, patient, sessionFetch } from "@/lib/supabase/session";

/**
 * Refreshes the session for this request. Updated cookies are written into
 * the request (so Server Components see them) and returned so the proxy can
 * set them on the response.
 */
export async function refreshSession(request: NextRequest, url: string, key: string) {
  const pending: { name: string; value: string; options: object }[] = [];
  const supabase = createServerClient(url, key, {
    global: { fetch: sessionFetch },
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
  let status: "in" | "out" | "unknown";
  try {
    status = (await currentUserId(supabase.auth)) ? "in" : "out";
  } catch {
    // Not reported here: a private page asks the same, fails the same way and is.
    status = "unknown";
  }
  return {
    status,
    cookies: pending,
    /** Asks the server whether the session still exists and, if it doesn't, forgets its cookie. */
    forgetIfOver: async () => {
      const over = await patient(supabase.auth.getUser()).then(
        ({ error }) => error !== null && isSessionOver(error),
        () => false,
      );
      if (over) await supabase.auth.signOut({ scope: "local" });
      return over;
    },
  };
}
