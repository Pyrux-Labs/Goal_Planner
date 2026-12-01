import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { runRemindersJob } from "@/lib/reminders-job";
import { runSocialPushJob } from "@/lib/social-push-job";
import { createAdminClient } from "@/lib/supabase/admin";

function authorized(header: string | null): boolean {
  const secret = serverEnv.cronSecret;
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Called every minute by pg_cron: reminders and social pushes (see *_reminders_feeds.sql, *_social.sql). */
export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const report = await runRemindersJob(admin);
  const social = await runSocialPushJob(admin);
  return NextResponse.json({ ...report, social });
}
