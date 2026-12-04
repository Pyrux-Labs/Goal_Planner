import { schemas, type ErrorKey } from "@gp/core";
import { forgetProfile } from "./profile";
import { supabase } from "./supabase";

export type ProfileFields = Partial<Record<"username" | "display_name", ErrorKey>>;

/** Same validation and error mapping as the web's updateProfile. */
export async function saveProfile(userId: string, input: { username: string; display_name: string }): Promise<{ ok: true } | { ok: false; fields: ProfileFields; error?: ErrorKey }> {
  const parsed = schemas.profilePatch.safeParse({ username: input.username, display_name: input.display_name.trim() || null });
  if (!parsed.success) {
    const fields: ProfileFields = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "username") fields.username = "username_invalid";
      if (issue.path[0] === "display_name") fields.display_name = "required";
    }
    return { ok: false, fields };
  }
  const { username, display_name } = parsed.data;
  const { error } = await supabase
    .from("profiles")
    .update({ ...(username === undefined ? {} : { username }), ...(display_name === undefined ? {} : { display_name }) })
    .eq("id", userId);
  if (error) return error.code === "23505" ? { ok: false, fields: { username: "username_taken" } } : { ok: false, fields: {}, error: "unknown" };
  forgetProfile(userId);
  return { ok: true };
}
