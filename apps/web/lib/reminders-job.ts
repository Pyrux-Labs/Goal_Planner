import "server-only";
import { Temporal } from "@gp/core";
import type { Database } from "@gp/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createTranslator } from "next-intl";
import { isLocale } from "@/i18n/config";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { nextJob, parkedJob } from "@/lib/reminder-rows";
import { deliver, type PushPayload } from "@/lib/push";
import { reportServerError } from "@/lib/telemetry/server";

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

  const batch: { userId: string; payload: PushPayload }[] = [];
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
    batch.push({
      userId: job.user_id,
      payload: { title: job.title, body, tag: `${job.reminder_id}:${job.occurrence_date}`, url: `/?d=${job.occurrence_date}` },
    });
    notifications.push({
      user_id: job.user_id,
      type: "reminder",
      payload: { item_id: job.item_id, occurrence: job.occurrence_date, title: job.title },
    });
  }

  const { sent, gone } = await deliver(admin, batch);
  report.sent = sent;
  report.gone = gone;
  if (notifications.length > 0) await admin.from("notifications").insert(notifications);
  // Done with these fires: the schedule step materializes each one's next fire.
  await admin.from("reminder_jobs").delete().in("reminder_id", claimed.map((c) => c.reminder_id));
}

async function schedule(admin: Admin, now: Temporal.Instant, report: JobReport) {
  const { data: rows, error } = await admin.rpc("reminders_to_schedule", { p_limit: 500 });
  if (error) throw new Error(error.message);
  const jobs = rows.map((row) => {
    let job: ReturnType<typeof nextJob> = null;
    try {
      job = nextJob(row, now);
    } catch (thrown) {
      // One item that can't be worked out must not stop everybody's reminders.
      reportServerError(thrown, { place: "jobs/reminders", kind: "route" });
    }
    if (job) report.scheduled += 1;
    return job ?? parkedJob(row, now);
  });
  if (jobs.length === 0) return;
  const { error: upsertError } = await admin.from("reminder_jobs").upsert(jobs, { onConflict: "reminder_id" });
  if (upsertError) throw new Error(upsertError.message);
}

/** One run: send what's due, then compute next fires for anything unscheduled. */
export async function runRemindersJob(admin: Admin, now = Temporal.Now.instant()): Promise<JobReport> {
  const report: JobReport = { sent: 0, skipped: 0, gone: 0, scheduled: 0 };
  await sendDue(admin, now, report);
  await schedule(admin, now, report);
  return report;
}
