"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { TOKEN_PREFIX } from "@/lib/api/principal";
import type { ErrorKey } from "@/lib/auth-errors";
import { errorKey } from "@/lib/domain-errors";
import { hashFeedToken } from "@/lib/feed-token";
import { refreshApp } from "@/lib/refresh-app";
import { must } from "@/lib/supabase/must";
import { createClient, getUserId } from "@/lib/supabase/server";

export type TokenState = { status: "idle" } | { status: "created"; token: string; name: string } | { status: "error"; error: string };

const tokenInput = z.object({
  name: z.string().trim().min(1).max(60),
  scope: z.enum(["read", "read_write"]),
});

/** Creates a personal token; the plain value is returned once and never stored. */
export async function createToken(_prev: TokenState, fd: FormData): Promise<TokenState> {
  const parsed = tokenInput.safeParse({ name: fd.get("name"), scope: fd.get("scope") });
  if (!parsed.success) return { status: "error", error: "invalid" };
  if (!(await getUserId())) return { status: "error", error: "unauthenticated" };
  const token = `${TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_personal_token", {
    p_name: parsed.data.name,
    p_scope: parsed.data.scope,
    p_hash: hashFeedToken(token),
    p_prefix: token.slice(0, 8),
  });
  if (error) return { status: "error", error: error.message.includes("too_many") ? "too_many" : "failed" };
  revalidatePath("/settings/connections");
  return { status: "created", token, name: parsed.data.name };
}

export async function revokeToken(fd: FormData) {
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  must(await supabase.from("personal_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id.data));
  revalidatePath("/settings/connections");
}

const connectionInput = z.object({ client_id: z.string().min(1).max(200), access: z.enum(["read", "read_write"]).optional() });

export async function updateConnection(fd: FormData) {
  const parsed = connectionInput.safeParse({ client_id: fd.get("client_id"), access: fd.get("access") ?? undefined });
  if (!parsed.success) return;
  const supabase = await createClient();
  const intent = fd.get("intent");
  const patch =
    intent === "revoke"
      ? { revoked_at: new Date().toISOString() }
      : intent === "restore"
        ? { revoked_at: null }
        : parsed.data.access
          ? { access: parsed.data.access }
          : null;
  if (patch) must(await supabase.from("ai_connections").update(patch).eq("client_id", parsed.data.client_id));
  revalidatePath("/settings/connections");
}

/** Returns why it couldn't, or null when it's undone. */
export async function undoConnectionAction(_prev: ErrorKey | null, fd: FormData): Promise<ErrorKey | null> {
  const actionId = z.coerce.number().int().positive().safeParse(fd.get("action_id"));
  if (!actionId.success) return "unknown";
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo", { p_action_id: actionId.data });
  if (error) return errorKey(error.code);
  refreshApp();
  return null;
}

const consentInput = z.object({
  authorization_id: z.string().min(1).max(200),
  decision: z.enum(["approve", "deny"]),
  access: z.enum(["read", "read_write"]),
});

/** Consent screen decision: records the access level, then hands back to the OAuth server. */
export async function decideConsent(fd: FormData) {
  const parsed = consentInput.safeParse(Object.fromEntries(fd));
  if (!parsed.success) redirect("/settings/connections");
  const v = parsed.data;
  const supabase = await createClient();
  if (v.decision === "approve") {
    // The client comes from the authorization request itself, never from the form.
    const { data: details } = await supabase.auth.oauth.getAuthorizationDetails(v.authorization_id);
    if (!details || !("client" in details)) redirect("/settings/connections");
    const client = details.client;
    const { error } = await supabase.rpc("upsert_ai_connection", { p_client_id: client.id, p_client_name: client.name || client.id, p_access: v.access });
    if (error) redirect("/settings/connections");
    const { data } = await supabase.auth.oauth.approveAuthorization(v.authorization_id);
    redirect(data?.redirect_url ?? "/settings/connections");
  }
  const { data } = await supabase.auth.oauth.denyAuthorization(v.authorization_id);
  redirect(data?.redirect_url ?? "/");
}
