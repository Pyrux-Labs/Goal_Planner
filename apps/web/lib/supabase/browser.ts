import type { Database } from "@gp/db";
import { createBrowserClient } from "@supabase/ssr";
import { guardRefresh } from "@/lib/supabase/refresh-guard";

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Browser client (cookie session shared with the server). Config comes from the server via props. */
export function getBrowserClient(url: string, key: string) {
  client ??= createBrowserClient<Database>(url, key, { global: { fetch: guardRefresh((input, init) => fetch(input, init)) } });
  return client;
}
