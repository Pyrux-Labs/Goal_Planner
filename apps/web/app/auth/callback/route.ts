import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

/** OAuth (PKCE) return: exchange the code and check the result before trusting it. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (!code || searchParams.has("error")) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  // The profile is created by a trigger in the same transaction as the user;
  // if it is somehow missing, fail loudly instead of leaving a half account.
  // A failed read says nothing about it: the next page asks again.
  const { data: profile, error: readError } = await supabase.from("profiles").select("id").eq("id", data.user.id).maybeSingle();
  if (!profile && !readError) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  return NextResponse.redirect(new URL(next, origin));
}
