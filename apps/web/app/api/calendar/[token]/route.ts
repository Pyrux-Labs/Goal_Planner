import { NextResponse } from "next/server";
import { hashFeedToken } from "@/lib/feed-token";
import { buildIcs } from "@/lib/ics";
import { readAll } from "@/lib/read-all";
import { createAdminClient } from "@/lib/supabase/admin";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * Private subscription feed (Google/Apple/Outlook poll it). The token in the
 * URL is the credential: only its hash is stored, and every query below is
 * filtered by the user it resolves to.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/calendar/[token]">) {
  const token = (await params).token.replace(/\.ics$/, "");
  if (!TOKEN.test(token)) return new NextResponse("Not found", { status: 404 });
  const admin = createAdminClient();
  if (!admin) return new NextResponse("Not available", { status: 503 });

  const { data: feed, error } = await admin.from("calendar_feeds").select("user_id").eq("token_hash", hashFeedToken(token)).maybeSingle();
  if (error) throw new Error(error.message);
  if (!feed) return new NextResponse("Not found", { status: 404 });
  const userId = feed.user_id;

  const [items, exceptions] = await Promise.all([
    readAll((a, b) => admin.from("items").select("*").eq("user_id", userId).is("deleted_at", null).order("id").range(a, b)),
    readAll((a, b) => admin.from("item_exceptions").select("*").eq("user_id", userId).order("id").range(a, b)),
  ]);
  await admin.from("calendar_feeds").update({ last_used_at: new Date().toISOString() }).eq("user_id", userId);

  return new NextResponse(buildIcs(items, exceptions), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}
