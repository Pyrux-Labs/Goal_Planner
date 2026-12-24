import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { Json } from "@gp/db";
import type { z } from "zod";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { reportServerError } from "@/lib/telemetry/server";
import { ApiError } from "./errors";
import { operation, type OperationName } from "./operations";
import { resolvePrincipal, resourceMetadataUrl, takeRateLimit, type Principal } from "./principal";

export type Method = "GET" | "POST" | "PATCH" | "DELETE";

interface Parts {
  params: Record<string, string>;
  query: URLSearchParams;
  body: Record<string, unknown>;
}

export interface RestRoute {
  method: Method;
  /** OpenAPI-style path below /api/v1, e.g. "/items/{id}". */
  path: string;
  op: OperationName;
  summary: string;
  status?: number;
  /** Query keys documented (and read) for this route. */
  query?: readonly string[];
  input: (parts: Parts) => unknown;
}

const q = (query: URLSearchParams, key: string) => query.get(key) ?? undefined;

export const ROUTES: readonly RestRoute[] = [
  { method: "GET", path: "/agenda", op: "get_agenda", summary: "Agenda for a date range", query: ["from", "to"], input: ({ query }) => ({ from: q(query, "from"), to: q(query, "to") }) },
  { method: "GET", path: "/search", op: "search", summary: "Search items and goals", query: ["q"], input: ({ query }) => ({ query: q(query, "q") }) },
  { method: "GET", path: "/goals", op: "list_goals", summary: "List goals", input: () => ({}) },
  { method: "POST", path: "/items", op: "create_item", summary: "Create an item", status: 201, input: ({ body }) => body },
  { method: "PATCH", path: "/items/{id}", op: "update_item", summary: "Update an item", input: ({ body, params }) => ({ ...body, id: params.id }) },
  {
    method: "DELETE",
    path: "/items/{id}",
    op: "delete_item",
    summary: "Delete an item or some of its occurrences",
    query: ["scope", "occurrence"],
    input: ({ params, query }) => ({ id: params.id, scope: q(query, "scope"), occurrence: q(query, "occurrence") }),
  },
  { method: "POST", path: "/items/{id}/move", op: "move_item", summary: "Move an occurrence", input: ({ body, params }) => ({ ...body, id: params.id }) },
  { method: "POST", path: "/entries/complete", op: "complete", summary: "Complete an occurrence", input: ({ body }) => body },
  { method: "POST", path: "/goals", op: "create_goal", summary: "Create a goal", status: 201, input: ({ body }) => body },
  { method: "PATCH", path: "/goals/{id}", op: "update_goal", summary: "Update a goal", input: ({ body, params }) => ({ ...body, id: params.id }) },
  {
    method: "DELETE",
    path: "/goals/{id}",
    op: "delete_goal",
    summary: "Delete a goal",
    query: ["delete_items"],
    input: ({ params, query }) => ({ id: params.id, delete_items: q(query, "delete_items") === "true" }),
  },
  { method: "POST", path: "/undo", op: "undo", summary: "Undo a write by action_id", input: ({ body }) => body },
];

function match(method: Method, segments: readonly string[]): { route: RestRoute; params: Record<string, string> } | null {
  for (const route of ROUTES) {
    if (route.method !== method) continue;
    const parts = route.path.slice(1).split("/");
    if (parts.length !== segments.length) continue;
    const params: Record<string, string> = {};
    const ok = parts.every((part, i) => {
      const seg = segments[i] ?? "";
      if (part.startsWith("{")) {
        params[part.slice(1, -1)] = seg;
        return true;
      }
      return part === seg;
    });
    if (ok) return { route, params };
  }
  return null;
}

function errorResponse(error: ApiError, origin: string, issues?: z.core.$ZodIssue[]) {
  const headers: Record<string, string> = {};
  if (error.status === 401) {
    headers["WWW-Authenticate"] = `Bearer error="${error.code}", resource_metadata="${resourceMetadataUrl(origin)}"`;
  }
  if (error.status === 403) headers["WWW-Authenticate"] = `Bearer error="insufficient_scope", scope="read_write"`;
  if (error.status === 429) headers["Retry-After"] = "60";
  return NextResponse.json({ error: { code: error.code, message: error.message, ...(issues ? { issues } : {}) } }, { status: error.status, headers });
}

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

/**
 * Idempotency-Key: the first request with a key reserves it, a replay with
 * the same body gets the stored response, a different body is rejected.
 */
async function withIdempotency(p: Principal, key: string | null, request: unknown, run: () => Promise<{ status: number; body: unknown }>) {
  const admin = createAdminClient();
  if (!key || !admin) return run();
  if (key.length < 8 || key.length > 200) throw new ApiError(400, "invalid_idempotency_key");
  const requestHash = hash(request);
  const { error: reserveError } = await admin.from("idempotency_keys").insert({ user_id: p.userId, key, request_hash: requestHash });
  if (reserveError) {
    const { data: prior, error: readError } = await admin.from("idempotency_keys").select("request_hash, response").eq("user_id", p.userId).eq("key", key).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!prior) throw new ApiError(409, "conflict");
    if (prior.request_hash !== requestHash) throw new ApiError(422, "idempotency_key_reused", "This Idempotency-Key was used with a different request");
    if (prior.response === null) throw new ApiError(409, "in_progress", "A request with this Idempotency-Key is still running");
    const stored = prior.response as { status: number; body: unknown };
    return { ...stored, replayed: true };
  }
  try {
    const result = await run();
    await admin.from("idempotency_keys").update({ response: JSON.parse(JSON.stringify(result)) as Json }).eq("user_id", p.userId).eq("key", key);
    return result;
  } catch (error) {
    // Failed requests don't burn the key: the client can retry with it.
    await admin.from("idempotency_keys").delete().eq("user_id", p.userId).eq("key", key);
    throw error;
  }
}

export async function handleRest(request: Request, method: Method, segments: readonly string[]): Promise<Response> {
  const url = new URL(request.url);
  try {
    const found = match(method, segments);
    if (!found) throw new ApiError(404, "not_found", "No such endpoint");
    const { route, params } = found;
    const op = operation(route.op);

    const principal = await resolvePrincipal(request);
    if (!(await takeRateLimit(principal, serverEnv.apiRateLimit))) throw new ApiError(429, "rate_limited", "Too many requests");
    if (op.write && principal.access !== "read_write") throw new ApiError(403, "insufficient_scope", "This token is read-only");

    let body: Record<string, unknown> = {};
    if (method === "POST" || method === "PATCH") {
      const parsed: unknown = await request.json().catch(() => null);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new ApiError(400, "invalid_json");
      body = parsed as Record<string, unknown>;
    }
    const input = op.input.safeParse(route.input({ params, query: url.searchParams, body }));
    if (!input.success) return errorResponse(new ApiError(400, "invalid_input", "The request doesn't match the schema"), url.origin, input.error.issues);

    const key = op.write ? request.headers.get("idempotency-key") : null;
    const result = await withIdempotency(principal, key, { method, path: url.pathname, input: input.data }, async () => ({
      status: route.status ?? 200,
      body: await op.run(principal, input.data, key ?? undefined),
    }));
    return NextResponse.json(result.body, {
      status: result.status,
      headers: "replayed" in result ? { "Idempotent-Replayed": "true" } : {},
    });
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error, url.origin);
    console.error(error);
    reportServerError(error, { place: `/api/v1/${segments[0] ?? ""}`, kind: "api", method });
    return errorResponse(new ApiError(500, "internal", "Something went wrong"), url.origin);
  }
}
