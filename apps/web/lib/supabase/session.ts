import { AuthRetryableFetchError, isAuthError, isAuthSessionMissingError, type AuthError, type SupabaseClient } from "@supabase/supabase-js";
import { guardRefresh, isVerdict } from "@/lib/supabase/refresh-guard";
import { dbFetch } from "@/lib/telemetry/db-fetch";

/** supabase-js retries a failed refresh for 25 s; nobody waits that long for a page. The proxy and the page can each wait this once. */
const PATIENCE_MS = 4000;

/**
 * The server says this session is no longer valid: signed out or deleted on
 * another device, or a password change. Its cookie still verifies until it
 * expires, up to an hour. A failure of the login service is not that.
 */
export function isSessionOver(error: AuthError): boolean {
  return isAuthSessionMissingError(error) || isVerdict(error.status ?? 0, error.code);
}

/** `fetch` for the server's clients that hold a session: failures get reported and an outage keeps the cookie. */
export const sessionFetch = guardRefresh(dbFetch);

/** The login service's answer, or its failure if it takes too long. */
export async function patient<T>(answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new AuthRetryableFetchError("The login service did not answer", 0));
    }, PATIENCE_MS);
  });
  try {
    return await Promise.race([answer, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** The verified claims of a token (the session's, unless given one), null when it isn't valid. Throws when the login service can't say. */
export async function validClaims(auth: SupabaseClient["auth"], token?: string) {
  const { data, error } = await patient(auth.getClaims(token)).catch((failure: unknown) => {
    if (isAuthError(failure)) throw failure;
    return { data: null, error: null }; // It throws like this only with a token it can't even read.
  });
  if (error && !isSessionOver(error)) throw error;
  return data?.claims ?? null;
}

/** The signed-in person. A connected AI's token names one too, but it carries `client_id`: it is no session of the app. */
export function sessionUserId(claims: { sub: string; client_id?: unknown } | null): string | null {
  return claims && !claims.client_id ? claims.sub : null;
}

/** The signed-in user id, null when signed out. Throws when the login service can't say. */
export async function currentUserId(auth: SupabaseClient["auth"]): Promise<string | null> {
  return sessionUserId(await validClaims(auth));
}
