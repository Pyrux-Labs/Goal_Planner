"use server";

import { schemas } from "@gp/core";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/auth-errors";
import { LOCALE_COOKIE } from "@/i18n/config";
import { getViewer } from "@/lib/profile";
import { refreshApp } from "@/lib/refresh-app";
import { createClient, getUserId } from "@/lib/supabase/server";

type Defined<T> = { [K in keyof T]?: Exclude<T[K], undefined> };

/** Drops undefined keys (Zod partials vs exactOptionalPropertyTypes). */
function defined<T extends object>(value: T): Defined<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Defined<T>;
}

const ONE_YEAR = 60 * 60 * 24 * 365;

function formObject(fd: FormData, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const v = fd.get(key);
    if (typeof v !== "string") continue;
    out[key] = key === "week_start" ? Number(v) : key === "display_name" ? v.trim() || null : v;
  }
  return out;
}

const PROFILE_KEYS = [
  "username",
  "display_name",
  "timezone",
  "locale",
  "week_start",
  "quiet_start",
  "quiet_end",
  "default_visibility",
] as const;

/** Updates the caller's profile (onboarding and settings). */
export async function updateProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await getUserId();
  if (!userId) redirect("/login");

  const parsed = schemas.profilePatch.safeParse(formObject(fd, PROFILE_KEYS));
  if (!parsed.success) {
    const fields: FormState["fields"] = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fields[key] = key === "username" ? "username_invalid" : "required";
    }
    return { fields };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(defined(parsed.data)).eq("id", userId);
  if (error) {
    if (error.code === "23505") return { fields: { username: "username_taken" } };
    return { error: "unknown" };
  }

  if (parsed.data.locale) {
    (await cookies()).set(LOCALE_COOKIE, parsed.data.locale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
  }

  if (fd.get("from") === "onboarding") redirect("/onboarding/goal");
  refreshApp();
  return { ok: true };
}

/** Points the profile at a freshly uploaded avatar and removes the previous file. */
export async function setAvatar(path: string): Promise<FormState> {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  if (!path.startsWith(`${userId}/`) || !/^[0-9a-f-]{36}\/avatar-\d+\.webp$/.test(path)) return { error: "upload" };

  const supabase = await createClient();
  const { data: before, error: readError } = await supabase.from("profiles").select("avatar_path").eq("id", userId).single();
  if (readError) return { error: "upload" };
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId);
  if (error) return { error: "upload" };
  if (before.avatar_path && before.avatar_path !== path) {
    await supabase.storage.from("avatars").remove([before.avatar_path]);
  }
  revalidatePath("/settings");
  return { ok: true };
}

/** Deletes the account: Storage files first (API only), then every row in one DB function. */
export async function deleteAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const { id, email } = await getViewer();
  const typed = fd.get("confirm");
  if (typeof typed !== "string" || typed.trim().toLowerCase() !== email.toLowerCase()) {
    return { fields: { confirm: "confirm_mismatch" } };
  }

  const supabase = await createClient();
  const { data: files, error: listError } = await supabase.storage.from("avatars").list(id);
  // Nobody can reach these files once the account is gone.
  if (listError) return { error: "unknown" };
  if (files.length > 0) {
    const { error } = await supabase.storage.from("avatars").remove(files.map((f) => `${id}/${f.name}`));
    if (error) return { error: "unknown" };
  }

  const { error } = await supabase.rpc("delete_account");
  if (error) return { error: "unknown" };
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
