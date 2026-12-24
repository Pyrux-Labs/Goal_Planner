"use server";

import { randomBytes } from "node:crypto";
import { DomainError } from "@gp/db";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashFeedToken } from "@/lib/feed-token";
import { createClient, getUserId } from "@/lib/supabase/server";

const uuid = z.uuid();
const refresh = () => {
  revalidatePath("/friends");
  revalidatePath("/u/[username]", "page");
  revalidatePath("/items/[id]/people", "page");
};

/** Things changed since the page was drawn (no longer friends, the request is gone): the fresh page shows it. */
const REFUSED: readonly string[] = [DomainError.notFound, DomainError.forbidden, DomainError.invalidInput];

/** Any other failure throws: a page that comes back as if it had worked would be a lie. */
function settle({ error }: { error: { code: string; message: string } | null }) {
  if (error && !REFUSED.includes(error.code)) throw new Error(error.message);
}

/** Buttons on a profile or list row: one form, the intent says what to do. */
export async function friendAction(fd: FormData) {
  const intent = fd.get("intent");
  const supabase = await createClient();
  const userId = uuid.safeParse(fd.get("user_id"));
  const friendshipId = uuid.safeParse(fd.get("friendship_id"));
  const username = z.string().regex(/^[a-z0-9_]{3,30}$/).safeParse(fd.get("username"));
  if (intent === "add" && username.success) settle(await supabase.rpc("send_friend_request", { p_username: username.data }));
  if ((intent === "accept" || intent === "decline") && friendshipId.success) {
    settle(await supabase.rpc("respond_friend_request", { p_friendship_id: friendshipId.data, p_accept: intent === "accept" }));
  }
  if (intent === "remove" && userId.success) settle(await supabase.rpc("remove_friend", { p_user_id: userId.data }));
  if (intent === "block" && userId.success) settle(await supabase.rpc("block_user", { p_user_id: userId.data }));
  if (intent === "unblock" && userId.success) settle(await supabase.rpc("unblock_user", { p_user_id: userId.data }));
  refresh();
  if (intent === "block") redirect("/friends");
}

export type InviteState = { status: "idle" } | { status: "created"; url: string } | { status: "error" };

async function origin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "www.goalplanner.com.ar"}`;
}

/** A single-use-ish link (10 uses, 14 days). The plain token only lives in the URL. */
export async function createInviteLink(_prev: InviteState, fd: FormData): Promise<InviteState> {
  const itemId = uuid.safeParse(fd.get("item_id"));
  const token = randomBytes(18).toString("base64url");
  const supabase = await createClient();
  const { error } = await supabase.from("invites").insert({
    kind: itemId.success ? "item" : "friend",
    item_id: itemId.success ? itemId.data : null,
    token_hash: hashFeedToken(token),
    max_uses: 10,
  });
  if (error) return { status: "error" };
  return { status: "created", url: `${await origin()}/invite/${token}` };
}

export async function acceptInvite(fd: FormData) {
  const token = z.string().regex(/^[\w-]{20,40}$/).safeParse(fd.get("token"));
  if (!token.success) redirect("/friends");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invite", { p_token_hash: hashFeedToken(token.data) });
  if (error || typeof data !== "object" || data === null || Array.isArray(data)) redirect(`/invite/${token.data}?error=1`);
  refresh();
  const itemId = "item_id" in data && typeof data.item_id === "string" ? data.item_id : null;
  redirect(itemId ? `/items/${itemId}/people` : "/friends");
}

export async function memberAction(fd: FormData) {
  const itemId = uuid.safeParse(fd.get("item_id"));
  const userId = uuid.safeParse(fd.get("user_id"));
  if (!itemId.success) return;
  const supabase = await createClient();
  const intent = fd.get("intent");
  if (intent === "share" && userId.success) settle(await supabase.rpc("share_item", { p_item_id: itemId.data, p_user_id: userId.data }));
  if (intent === "remove" && userId.success) settle(await supabase.from("item_members").delete().eq("item_id", itemId.data).eq("user_id", userId.data));
  if (intent === "notify") {
    const on = fd.get("notify") === "on";
    const sub = await getUserId();
    if (sub) settle(await supabase.from("item_members").update({ notify: on }).eq("item_id", itemId.data).eq("user_id", sub));
  }
  if (intent === "leave") {
    const sub = await getUserId();
    if (sub) settle(await supabase.from("item_members").delete().eq("item_id", itemId.data).eq("user_id", sub));
    refresh();
    redirect("/friends");
  }
  refresh();
}

export async function toggleKudos(fd: FormData) {
  const parsed = z
    .object({ item_id: uuid, to_user_id: uuid, occurrence: z.iso.date(), on: z.enum(["0", "1"]) })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return;
  const v = parsed.data;
  const supabase = await createClient();
  if (v.on === "1") {
    await supabase.from("reactions").insert({ item_id: v.item_id, to_user_id: v.to_user_id, occurrence_date: v.occurrence });
  } else {
    await supabase.from("reactions").delete().eq("item_id", v.item_id).eq("to_user_id", v.to_user_id).eq("occurrence_date", v.occurrence);
  }
  revalidatePath("/friends");
  revalidatePath("/items/[id]/people", "page");
}
