/** 4xx answers that pass by themselves: a timeout, two refreshes at once, too many requests. */
const PASSING = new Set([408, 409, 429]);

/** The login service refused the request itself. Without a code it is the gateway talking (it refused our key). */
export function isVerdict(status: number, code: unknown): boolean {
  return typeof code === "string" && status >= 400 && status < 500 && !PASSING.has(status);
}

/**
 * `fetch` for the clients that hold a session, on the server and in the
 * browser. A refresh refused for any reason but the token itself reaches
 * supabase-js as a 503, the only failure that doesn't make it delete the
 * session's cookie.
 */
export function guardRefresh(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await send(input, init);
    const { searchParams } = new URL(input instanceof Request ? input.url : input);
    if (response.ok || searchParams.get("grant_type") !== "refresh_token") return response;
    const body = (await response.clone().json().catch(() => null)) as { code?: unknown; error_code?: unknown } | null;
    if (isVerdict(response.status, typeof body?.code === "string" ? body.code : body?.error_code)) return response;
    return new Response(response.body, { status: 503, statusText: response.statusText });
  };
}
