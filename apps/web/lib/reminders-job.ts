import "server-only";
import { Temporal, nextFire, outsideQuietHours } from "@gp/core";
import type { Database } from "@gp/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createTranslator } from "next-intl";
import { isLocale } from "@/i18n/config";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { reminderFromRow } from "@/lib/reminder-rows";
import { sendPush, type PushSubscriptionRow } from "@/lib/push";

type Admin = SupabaseClient<Database>;

/** A reminder that fired more than this late (cron outage) is skipped, not sent. */
const STALE_MINUTES = 30;

export interface JobReport {
  sent: number;
  skipped: number;
  gone: number;
  scheduled: number;
}

const MESSAGES = { es, en } as const;

function messagesFor(locale: string) {
  const l = isLocale(locale) ? locale : "es";
  return createTranslator({ locale: l, messages: MESSAGES[l], namespace: "reminders" });
}

async function sendDue(admin: Admin, now: Temporal.Instant, report: JobReport) {
  const { data: claimed, error } = await admin.rpc("claim_reminder_jobs", { p_limit: 200 });
  if (error) throw new Error(error.message);
  if (claimed.length === 0) return;

  const users = [...new Set(claimed.map((c) => c.user_id))];
  const { data: subs, error: subError } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, keys")
    .in("user_id", users)
    .eq("kind", "webpush");
  if (subError) throw new Error(subError.message);
  const byUser = new Map<string, PushSubscriptionRow[]>();
  for (const s of subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  const gone = new Set<string>();
  const notifications: Database["public"]["Tables"]["notifications"]["Insert"][] = [];
  for (const job of claimed) {
    const late = now.since(Temporal.Instant.from(job.fire_at)).total("minutes");
    if (job.done || late > STALE_MINUTES) {
      report.skipped += 1;
      continue;
    }
    const t = messagesFor(job.locale);
    const time = job.start_time.slice(0, 5);
    const body = [job.all_day ? t("allDay") : t("at", { time }), job.location].filter(Boolean).join(" · ");
    const payload = { title: job.title, body, tag: `${job.reminder_id}:${job.occurrence_date}`, url: `/?d=${job.occurrence_date}` };
    for (const sub of byUser.get(job.user_id) ?? []) {
      const result = await sendPush(sub, payload);
      if (result === "gone") gone.add(sub.id);
      if (result === "sent") report.sent += 1;
    }
    notifications.push({
      user_id: job.user_id,
      type: "reminder",
      payload: { item_id: job.item_id, occurrence: job.occurrence_date, title: job.title },
    });
  }

  if (gone.size > 0) {
    await admin.from("push_subscriptions").delete().in("id", [...gone]);
    report.gone = gone.size;
  }
  if (notifications.length > 0) await admin.from("notifications").insert(notifications);
  // Done with these fires: the schedule step materializes each one's next fire.
  await admin.from("reminder_jobs").delete().in("reminder_id", claimed.map((c) => c.reminder_id));
}

async function schedule(admin: Admin, now: Temporal.Instant, report: JobReport) {
  const { data: rows, error } = await admin.rpc("reminders_to_schedule", { p_limit: 500 });
  if (error) throw new Error(error.message);
  const jobs: Database["public"]["Tables"]["reminder_jobs"]["Insert"][] = [];
  for (const row of rows) {
    const input = reminderFromRow(row);
    if (!input) continue;
    const fire = nextFire({ ...input, after: now, timeZone: row.timezone });
    if (!fire) continue;
    const fireAt = outsideQuietHours(fire.fireAt, row.timezone, row.quiet_start, row.quiet_end);
    jobs.push({ reminder_id: row.reminder_id, user_id: row.user_id, occurrence_date: fire.occurrenceDate, fire_at: fireAt.toString() });
  }
  if (jobs.length > 0) {
    const { error: upsertError } = await admin.from("reminder_jobs").upsert(jobs, { onConflict: "reminder_id" });
    if (upsertError) throw new Error(upsertError.message);
  }
  report.scheduled = jobs.length;
}

/** One run: send what's due, then compute next fires for anything unscheduled. */
export async function runRemindersJob(admin: Admin, now = Temporal.Now.instant()): Promise<JobReport> {
  const report: JobReport = { sent: 0, skipped: 0, gone: 0, scheduled: 0 };
  await sendDue(admin, now, report);
  await schedule(admin, now, report);
  return report;
}
