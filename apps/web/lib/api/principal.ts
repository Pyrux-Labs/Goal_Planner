import "server-only";
import type { Json } from "@gp/db";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import { hashFeedToken } from "@/lib/feed-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "./errors";

type Access = "read" | "read_write";

/** Who is calling: a personal token or an OAuth client, always acting as one user. */
export interface Principal {
  userId: string;
  kind: "token" | "oauth";
  /** Personal token id, or the OAuth client id: what the audit log and history key on. */
  actorId: string;
  access: Access;
  timeZone: string;
  locale: "es" | "en";
}

export const TOKEN_PREFIX = "gp_";

export function resourceMetadataUrl(origin: string) {
  return `${origin}/.well-known/oauth-protected-resource`;
}

function admin() {
  const client = createAdminClient();
  if (!client) throw new ApiError(503, "not_configured", "The API is not configured on this server");
  return client;
}

async function profileOf(userId: string) {
  const { data, error } = await admin().from("profiles").select("timezone, locale").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new ApiError(401, "invalid_token");
  return { timeZone: data.timezone, locale: data.locale === "en" ? ("en" as const) : ("es" as const) };
}

// "Invalid token" makes a client forget its token: a failed read must never say it, so it throws (500).
async function fromPersonalToken(token: string): Promise<Principal> {
  const db = admin();
  const { data, error } = await db
    .from("personal_tokens")
    .select("id, user_id, scopes, revoked_at, expires_at, last_used_at")
    .eq("token_hash", hashFeedToken(token))
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.revoked_at || (data.expires_at && new Date(data.expires_at) < new Date())) {
    throw new ApiError(401, "invalid_token");
  }
  // Coarse "last used": one write every few minutes at most.
  if (!data.last_used_at || Date.now() - new Date(data.last_used_at).getTime() > 5 * 60_000) {
    await db.from("personal_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  }
  return {
    userId: data.user_id,
    kind: "token",
    actorId: data.id,
    access: data.scopes.includes("read_write") ? "read_write" : "read",
    ...(await profileOf(data.user_id)),
  };
}

/** Access tokens issued by the Supabase OAuth server carry the client id; plain session tokens don't. */
async function fromOAuthToken(token: string): Promise<Principal> {
  const db = admin();
  const { data, error } = await db.auth.getClaims(token);
  const claims = data?.claims;
  const clientId = typeof claims?.client_id === "string" ? claims.client_id : null;
  if (isAuthRetryableFetchError(error)) throw error;
  if (error || !claims?.sub) throw new ApiError(401, "invalid_token");
  if (!clientId) throw new ApiError(401, "invalid_token", "Use an OAuth access token or a personal token (gp_…)");
  const { data: connection, error: readError } = await db
    .from("ai_connections")
    .select("access, revoked_at, last_used_at")
    .eq("user_id", claims.sub)
    .eq("client_id", clientId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!connection || connection.revoked_at) throw new ApiError(401, "invalid_token", "This connection was revoked");
  if (!connection.last_used_at || Date.now() - new Date(connection.last_used_at).getTime() > 5 * 60_000) {
    await db.from("ai_connections").update({ last_used_at: new Date().toISOString() }).eq("user_id", claims.sub).eq("client_id", clientId);
  }
  return {
    userId: claims.sub,
    kind: "oauth",
    actorId: clientId,
    access: connection.access === "read_write" ? "read_write" : "read",
    ...(await profileOf(claims.sub)),
  };
}

export async function resolvePrincipal(request: Request): Promise<Principal> {
  if (!serverEnv.supabaseSecretKey) throw new ApiError(503, "not_configured", "The API is not configured on this server");
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const token = match?.[1];
  if (!token) throw new ApiError(401, "missing_token");
  return token.startsWith(TOKEN_PREFIX) ? fromPersonalToken(token) : fromOAuthToken(token);
}

/** One DB call as the principal (RLS applies; read-only callers can't write). */
export async function asPrincipal(p: Principal, fn: string, args: Record<string, unknown> = {}, idempotencyKey?: string) {
  const { data, error } = await admin().rpc("api_call", {
    p_user: p.userId,
    p_actor_kind: p.kind,
    p_actor_id: p.actorId,
    p_access: p.access,
    p_fn: fn,
    // Drops undefined fields (Zod output) so the payload is plain JSON.
    p_args: JSON.parse(JSON.stringify(args)) as Json,
    ...(idempotencyKey ? { p_idempotency_key: idempotencyKey } : {}),
  });
  return { data, error };
}

/** Token bucket per principal: `limit` requests per minute. */
export async function takeRateLimit(p: Principal, limit: number): Promise<boolean> {
  const { data, error } = await admin().rpc("rate_limit_take", {
    p_bucket: `${p.kind}:${p.actorId}`,
    p_capacity: limit,
    p_period_seconds: 60,
  });
  return error ? true : data >= 0;
}
