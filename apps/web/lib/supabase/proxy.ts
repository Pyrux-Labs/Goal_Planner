import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { sessionUserId } from "@/lib/supabase/session";

/**
 * Refreshes the session for this request. Updated cookies are written into
 * the request (so Server Components see them) and returned so the proxy can
 * set them on the response.
 */
export async function refreshSession(request: NextRequest, url: string, key: string) {
  const pending: { name: string; value: string; options: object }[] = [];
  const supabase = createServerClient(url, key, {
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
  return { userId: sessionUserId(data?.claims), cookies: pending };
}
