import { AuthRetryableFetchError, isAuthError, isAuthSessionMissingError, type AuthError, type SupabaseClient } from "@supabase/supabase-js";
import { dbFetch } from "@/lib/telemetry/db-fetch";

/** 4xx answers that pass by themselves: a timeout, two refreshes at once, too many requests. */
const PASSING = new Set([408, 409, 429]);

/** supabase-js retries a failed refresh for 25 s; nobody waits that long for a page. The proxy and the page can each wait this once. */
const PATIENCE_MS = 4000;

/** Without a code it is the gateway talking (it refused our key), not the login service. */
function isVerdict(status: number, code: unknown): boolean {
  return typeof code === "string" && status >= 400 && status < 500 && !PASSING.has(status);
}

/**
 * The server says this session is no longer valid: signed out or deleted on
 * another device, or a password change. Its cookie still verifies until it
 * expires, up to an hour. A failure of the login service is not that.
 */
export function isSessionOver(error: AuthError): boolean {
  return isAuthSessionMissingError(error) || isVerdict(error.status ?? 0, error.code);
}

/**
 * `fetch` for the clients that hold a session. A refresh refused for any
 * reason but the token itself reaches supabase-js as a 503, the only failure
 * that doesn't make it delete the session's cookie.
 */
export async function sessionFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await dbFetch(input, init);
  const { searchParams } = new URL(input instanceof Request ? input.url : input);
  if (response.ok || searchParams.get("grant_type") !== "refresh_token") return response;
  const body = (await response.clone().json().catch(() => null)) as { code?: unknown; error_code?: unknown } | null;
  if (isVerdict(response.status, typeof body?.code === "string" ? body.code : body?.error_code)) return response;
  return new Response(response.body, { status: 503, statusText: response.statusText });
}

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

/** The signed-in user id, null when signed out. Throws when the login service can't say. */
export async function currentUserId(auth: SupabaseClient["auth"]): Promise<string | null> {
  return (await validClaims(auth))?.sub ?? null;
}
