import { NextResponse, type NextRequest } from "next/server";
import { buildIcs } from "@/lib/ics";
import { readAll } from "@/lib/read-all";
import { createClient, getUserId } from "@/lib/supabase/server";

/** Download everything the user owns (JSON) or their calendar (.ics). RLS scopes every query. */
export async function GET(request: NextRequest) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "not_authenticated" }, { status: 401 });

  const format = request.nextUrl.searchParams.get("format") === "ics" ? "ics" : "json";
  const supabase = await createClient();
  const stamp = new Date().toISOString().slice(0, 10);

  let items, exceptions, entries, goals, reminders;
  try {
    [items, exceptions, entries, goals, reminders] = await Promise.all([
      readAll((a, b) => supabase.from("items").select("*").eq("user_id", userId).is("deleted_at", null).order("id").range(a, b)),
      readAll((a, b) => supabase.from("item_exceptions").select("*").eq("user_id", userId).order("id").range(a, b)),
      format === "json" ? readAll((a, b) => supabase.from("entries").select("*").eq("user_id", userId).order("id").range(a, b)) : [],
      format === "json" ? readAll((a, b) => supabase.from("goals").select("*").eq("user_id", userId).is("deleted_at", null).order("id").range(a, b)) : [],
      format === "json" ? readAll((a, b) => supabase.from("reminders").select("*").eq("user_id", userId).order("id").range(a, b)) : [],
    ]);
  } catch {
    return NextResponse.json({ error: "export_failed" }, { status: 500 });
  }

  if (format === "ics") {
    return new NextResponse(buildIcs(items, exceptions), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="goal-planner-${stamp}.ics"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const profile = await supabase.from("profiles").select("*").eq("id", userId).single();
  if (profile.error) return NextResponse.json({ error: "export_failed" }, { status: 500 });

  const body = {
    exported_at: new Date().toISOString(),
    format_version: 1,
    profile: profile.data,
    goals,
    items,
    item_exceptions: exceptions,
    entries,
    reminders,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="goal-planner-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
