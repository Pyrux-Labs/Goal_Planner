import "server-only";
import { Temporal, outsideQuietHours } from "@gp/core";
import type { Database } from "@gp/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createTranslator } from "next-intl";
import { isLocale } from "@/i18n/config";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { sendPush, type PushSubscriptionRow } from "@/lib/push";

type Admin = SupabaseClient<Database>;

/** An "X is done" nudge older than this isn't news anymore: inbox only. */
const STALE_MINUTES = 120;
const MESSAGES = { es, en } as const;

export interface SocialReport {
  pushed: number;
  quiet: number;
}

/**
 * Sends the queued "X already did it" pushes (the DB already keeps one per
 * shared habit per day per person and honours the notify switch). Quiet
 * hours and stale ones go to the inbox only.
 */
export async function runSocialPushJob(admin: Admin, now = Temporal.Now.instant()): Promise<SocialReport> {
  const report: SocialReport = { pushed: 0, quiet: 0 };
  const { data: claimed, error } = await admin.rpc("claim_social_pushes", { p_limit: 200 });
  if (error) throw new Error(error.message);
  if (claimed.length === 0) return report;

  const users = [...new Set(claimed.map((c) => c.recipient_id))];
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
  for (const c of claimed) {
    notifications.push({
      user_id: c.recipient_id,
      type: "social_done",
      payload: { item_id: c.item_id, occurrence: c.occurrence_date, actor: c.actor_name, title: c.item_title },
    });
    const stale = now.since(Temporal.Instant.from(c.created_at)).total("minutes") > STALE_MINUTES;
    const quiet = !outsideQuietHours(now, c.timezone, c.quiet_start, c.quiet_end).equals(now);
    if (stale || quiet) {
      report.quiet += 1;
      continue;
    }
    const locale = isLocale(c.locale) ? c.locale : "es";
    const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "socialPush" });
    const payload = {
      title: t("title", { name: c.actor_name }),
      body: t("body", { item: c.item_title }),
      tag: `social:${c.item_id}:${c.occurrence_date}`,
      url: `/items/${c.item_id}/people`,
    };
    for (const sub of byUser.get(c.recipient_id) ?? []) {
      const result = await sendPush(sub, payload);
      if (result === "gone") gone.add(sub.id);
      if (result === "sent") report.pushed += 1;
    }
  }
  if (gone.size > 0) await admin.from("push_subscriptions").delete().in("id", [...gone]);
  await admin.from("notifications").insert(notifications);
  return report;
}
