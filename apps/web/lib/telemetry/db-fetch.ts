import { reportServerError } from "./server";

/**
 * `fetch` for the server's Supabase clients. supabase-js returns failures as
 * values and the app turns them into "try again", so without this nobody
 * finds out that the database is failing.
 */

/** Part of normal use: no session, no row, invalid or repeated input, a rule of ours (raise exception), expired token. */
const EXPECTED = new Set(["28000", "P0001", "P0002", "22023", "22P02", "22007", "22008", "23503", "23505", "23514", "PGRST116", "PGRST301", "PGRST303"]);

/** "…/rest/v1/rpc/set_entry?…" → "rpc/set_entry". The query and the rest of the path carry ids and searches. */
function operationOf(input: RequestInfo | URL): { service: string; place: string } {
  const [, service = "", , first = "", second = ""] = new URL(input instanceof Request ? input.url : input).pathname.split("/");
  if (service !== "rest") return { service, place: `${service}/${first}` };
  return { service, place: first === "rpc" ? `rpc/${second}` : first };
}

function isUnexpected(status: number, service: string, code: string, message: string): boolean {
  // Before the status: PostgREST sends our "not found" (P0002) as a 500.
  if (EXPECTED.has(code)) return false;
  if (status >= 500) return true;
  if (service !== "rest" && service !== "auth") return false;
  // No code: the gateway refused our key. A HEAD answer has no body at all, so there is nothing to say about it.
  if (!code) return message !== "";
  // Wrong passwords and expired sessions are normal. Out of e-mails nobody can sign up; and the
  // request limit is per IP, which all our visitors share: past it nobody can sign in at all.
  if (service === "auth") return /^(email|request) rate limit/i.test(message);
  // Our functions raise 42501 on purpose; in Postgres' own words, for a signed-in user, a grant or a policy is missing.
  return code !== "42501" || (status === 403 && /^(permission denied|new row violates)/.test(message));
}

function report(place: string, message: string, cause?: unknown): void {
  const error = new Error(message, { cause });
  error.name = "DatabaseError";
  reportServerError(error, { place, kind: "database" });
}

async function inspect(response: Response, service: string, place: string): Promise<void> {
  const body = (await response.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const message = typeof body?.message === "string" ? body.message : "";
  if (isUnexpected(response.status, service, code, message)) report(place, `${code || String(response.status)} ${message}`.trim());
}

export async function dbFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { service, place } = operationOf(input);
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    if (!(error instanceof Error && error.name === "AbortError")) report(place, "unreachable", error);
    throw error;
  }
  if (!response.ok) void inspect(response.clone(), service, place);
  return response;
}
