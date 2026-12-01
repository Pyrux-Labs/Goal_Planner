import { NextResponse, type NextRequest } from "next/server";
import { buildIcs } from "@/lib/ics";
import { createClient, getUserId } from "@/lib/supabase/server";

const PAGE = 1000; // PostgREST max_rows: page instead of silently truncating (v1 bug)

async function allEntries(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("entries")
      .select("*")
      .eq("user_id", userId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length < PAGE) return { data: rows, error: null };
  }
}

/** Download everything the user owns (JSON) or their calendar (.ics). RLS scopes every query. */
export async function GET(request: NextRequest) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "not_authenticated" }, { status: 401 });

  const format = request.nextUrl.searchParams.get("format") === "ics" ? "ics" : "json";
  const supabase = await createClient();
  const stamp = new Date().toISOString().slice(0, 10);

  const [items, exceptions] = await Promise.all([
    supabase.from("items").select("*").eq("user_id", userId).is("deleted_at", null),
    supabase.from("item_exceptions").select("*").eq("user_id", userId),
  ]);
  if (items.error || exceptions.error) return NextResponse.json({ error: "export_failed" }, { status: 500 });

  if (format === "ics") {
    return new NextResponse(buildIcs(items.data, exceptions.data), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="goal-planner-${stamp}.ics"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const [profile, goals, entries, reminders] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("goals").select("*").eq("user_id", userId),
    allEntries(supabase, userId),
    supabase.from("reminders").select("*").eq("user_id", userId),
  ]);
  if (profile.error || goals.error || entries.error || reminders.error) {
    return NextResponse.json({ error: "export_failed" }, { status: 500 });
  }

  const body = {
    exported_at: new Date().toISOString(),
    format_version: 1,
    profile: profile.data,
    goals: goals.data,
    items: items.data,
    item_exceptions: exceptions.data,
    entries: entries.data,
    reminders: reminders.data,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="goal-planner-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
