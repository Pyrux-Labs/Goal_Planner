import type { Database } from "@gp/db";
import { createBrowserClient } from "@supabase/ssr";

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Browser client (cookie session shared with the server). Config comes from the server via props. */
export function getBrowserClient(url: string, key: string) {
  client ??= createBrowserClient<Database>(url, key);
  return client;
}
