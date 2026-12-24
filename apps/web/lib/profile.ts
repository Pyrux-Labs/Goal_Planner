import "server-only";
import type { ProfileRow } from "@gp/db";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient, getUserId } from "@/lib/supabase/server";
import { isSessionOver, patient } from "@/lib/supabase/session";

export interface Viewer {
  id: string;
  email: string;
  profile: ProfileRow;
}

/**
 * The signed-in user and their profile. Redirects to /login without a
 * session (never renders "empty data" for a signed-out user). Throws when the
 * database fails: that is not being signed out, and /login would send them back.
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const supabase = await createClient();
  const [profile, account] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    patient(supabase.auth.getUser()),
  ]);
  if (account.error) {
    if (isSessionOver(account.error)) redirect("/login");
    throw account.error;
  }
  if (profile.error) throw new Error(profile.error.message);
  if (!profile.data) throw new Error("signed in without a profile");
  return { id: userId, email: account.data.user.email ?? "", profile: profile.data };
});
