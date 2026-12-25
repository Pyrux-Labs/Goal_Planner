import type { Database } from "@gp/db";
import { guardRefresh } from "@/lib/supabase/refresh-guard";

async function create(url: string, key: string) {
  const { createBrowserClient } = await import("@supabase/ssr");
  return createBrowserClient<Database>(url, key, { global: { fetch: guardRefresh((input, init) => fetch(input, init)) } });
}

let client: ReturnType<typeof create> | undefined;

/**
 * Browser client (cookie session shared with the server). Config comes from the server via props.
 * Its 61 KB download when someone asks for it: no screen waits for them.
 */
export function getBrowserClient(url: string, key: string) {
  client ??= create(url, key).catch((error: unknown) => {
    client = undefined; // the download failed: the next call tries again
    throw error;
  });
  return client;
}
