import "server-only";
import type { ProfileRow } from "@gp/db";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient, getUserId } from "@/lib/supabase/server";

export interface Viewer {
  id: string;
  email: string;
  profile: ProfileRow;
}

/**
 * The signed-in user and their profile. Redirects to /login without a
 * session (never renders "empty data" for a signed-out user).
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const supabase = await createClient();
  const [{ data: profile }, { data: user }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.auth.getUser(),
  ]);
  if (!profile || !user.user) redirect("/login");
  return { id: userId, email: user.user.email ?? "", profile };
});
