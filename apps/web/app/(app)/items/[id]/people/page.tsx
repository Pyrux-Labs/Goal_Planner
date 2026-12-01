import { expandSeries, meetsTarget, todayIn } from "@gp/core";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/social/avatar";
import { InviteLink } from "@/components/social/invite-link";
import { groupStats } from "@/lib/group-stats";
import { getViewer } from "@/lib/profile";
import { memberAction } from "@/lib/social-actions";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("social");
  return { title: t("people") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WINDOW_DAYS = 30;
const small = "h-9 rounded-lg px-3 text-sm font-semibold";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A shared item: members, ranking, group streak, sharing and notifications. */
export default async function ItemPeoplePage({ params }: PageProps<"/items/[id]/people">) {
  const { id: me, profile } = await getViewer();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data: item } = await supabase.from("items").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!item) notFound();

  const today = todayIn(profile.timezone);
  const from = today.subtract({ days: WINDOW_DAYS - 1 });
  const [t, format, { data: people }, { data: exceptions }, { data: entries }, { data: friends }] = await Promise.all([
    getTranslations("social"),
    getFormatter(),
    supabase.rpc("item_people_list", { p_item_id: id }),
    supabase.from("item_exceptions").select("*").eq("item_id", id),
    supabase
      .from("entries")
      .select("user_id, occurrence_date, status, value")
      .eq("item_id", id)
      .gte("occurrence_date", from.toString())
      .lte("occurrence_date", today.toString()),
    supabase.rpc("list_friends"),
  ]);
  const owner = item.user_id === me;
  const members = people ?? [];
  const mine = members.find((m) => m.user_id === me);

  const expected = expandSeries(
    { id: item.id, allDay: item.all_day, dtstart: item.dtstart, tzid: item.tzid, durationMinutes: item.duration_minutes, rrule: item.rrule },
    { from, to: today, timeZone: profile.timezone },
    (exceptions ?? []).map((e) => ({
      occurrenceDate: e.occurrence_date,
      cancelled: e.cancelled,
      dtstart: e.dtstart,
      durationMinutes: e.duration_minutes,
      title: e.title,
      notes: e.notes,
      location: e.location,
    })),
  ).map((o) => o.occurrenceDate);
  const doneBy = new Map<string, Set<string>>(members.map((m) => [m.user_id, new Set<string>()]));
  for (const e of entries ?? []) {
    const done =
      e.status === "done" &&
      (item.measure !== "value" || meetsTarget(e.value, item.daily_target, item.target_op === "lte" ? "lte" : "gte"));
    if (done) doneBy.get(e.user_id)?.add(e.occurrence_date);
  }
  const stats = groupStats({ expected, doneBy, today });
  const byId = new Map(members.map((m) => [m.user_id, m]));
  const memberIds = new Set(members.map((m) => m.user_id));
  const addable = (friends ?? []).filter((f) => f.relation === "friend" && !memberIds.has(f.user_id));

  return (
    <main id="main" className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6 pb-28">
      <div className="flex flex-col gap-1">
        <Link href={(owner ? `/items/${id}` : "/friends") as Route} className="text-sm text-muted hover:text-text">
          {owner ? t("backToItem") : t("back")}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{item.title}</h1>
        <p className="text-sm text-muted">{t("peopleIntro", { count: members.length || 1 })}</p>
      </div>

      {members.length > 1 ? (
        <Section id="ranking" title={t("ranking")}>
          <p className="text-sm">
            {t("groupStreak", { count: stats.groupStreak })}
          </p>
          <ol className="flex flex-col gap-2">
            {stats.members.map((s, i) => {
              const m = byId.get(s.userId);
              if (!m) return null;
              return (
                <li key={s.userId} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2">
                  <span className="w-5 text-center text-sm font-bold text-muted">{i + 1}</span>
                  <Avatar path={m.avatar_path} name={m.username} />
                  <span className="min-w-0 grow truncate font-medium">
                    {m.display_name ?? `@${m.username}`}
                    {m.user_id === me ? <span className="text-sm text-faint">{` (${t("you")})`}</span> : null}
                  </span>
                  <span className="text-right text-xs text-muted">
                    <span className="block text-sm font-semibold text-text">{format.number(s.completion, { style: "percent" })}</span>
                    {t("streak", { count: s.current })}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-faint">{t("rankingWindow", { days: WINDOW_DAYS })}</p>
        </Section>
      ) : null}

      <Section id="members" title={t("people")}>
        <ul className="flex flex-col gap-3">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3">
              <Avatar path={m.avatar_path} name={m.username} />
              <Link href={`/u/${m.username}` as Route} className="min-w-0 grow truncate font-medium hover:underline">
                {m.display_name ?? `@${m.username}`}
              </Link>
              {m.role === "owner" ? <span className="text-xs text-muted">{t("ownerRole")}</span> : null}
              {owner && m.role !== "owner" ? (
                <form action={memberAction}>
                  <input type="hidden" name="item_id" value={id} />
                  <input type="hidden" name="user_id" value={m.user_id} />
                  <button type="submit" name="intent" value="remove" aria-label={t("removeLabel", { name: m.username })} className={`${small} border border-line hover:bg-raised`}>
                    {t("remove")}
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        {owner ? (
          <>
            {addable.length > 0 ? (
              <form action={memberAction} className="flex gap-2">
                <input type="hidden" name="item_id" value={id} />
                <input type="hidden" name="intent" value="share" />
                <label htmlFor="share-friend" className="sr-only">
                  {t("addFriendToItem")}
                </label>
                <select id="share-friend" name="user_id" className="h-11 min-w-0 grow rounded-xl border border-line bg-raised px-3 text-sm">
                  {addable.map((f) => (
                    <option key={f.user_id} value={f.user_id}>
                      {f.display_name ?? `@${f.username}`}
                    </option>
                  ))}
                </select>
                <button type="submit" className="h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
                  {t("addToItem")}
                </button>
              </form>
            ) : null}
            <InviteLink itemId={id} />
          </>
        ) : null}
      </Section>

      {mine && members.length > 1 ? (
        <Section id="notify" title={t("notifyTitle")}>
          <form action={memberAction} className="flex items-center justify-between gap-3">
            <input type="hidden" name="item_id" value={id} />
            <input type="hidden" name="intent" value="notify" />
            <input type="hidden" name="notify" value={mine.notify ? "off" : "on"} />
            <p className="text-sm text-muted">{t("notifyBody")}</p>
            <button type="submit" aria-pressed={mine.notify} className={`${small} shrink-0 bg-raised hover:bg-overlay aria-pressed:bg-accent aria-pressed:text-on-accent`}>
              {mine.notify ? t("on") : t("off")}
            </button>
          </form>
          {!owner ? (
            <form action={memberAction}>
              <input type="hidden" name="item_id" value={id} />
              <button type="submit" name="intent" value="leave" className={`${small} border border-line hover:bg-raised`}>
                {t("leave")}
              </button>
            </form>
          ) : null}
        </Section>
      ) : null}
    </main>
  );
}
