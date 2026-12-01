import type { Metadata, Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Avatar } from "@/components/social/avatar";
import { InviteLink } from "@/components/social/invite-link";
import { KudosButton } from "@/components/social/kudos-button";
import { getViewer } from "@/lib/profile";
import { friendAction } from "@/lib/social-actions";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("social");
  return { title: t("title") };
}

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

const who = (p: { display_name: string | null; username: string | null }) => p.display_name ?? `@${p.username ?? "?"}`;

export default async function FriendsPage({ searchParams }: PageProps<"/friends">) {
  const { id: me } = await getViewer();
  const qRaw = (await searchParams).q;
  const q = typeof qRaw === "string" ? qRaw.trim().toLowerCase().replace(/^@/, "").slice(0, 30) : "";
  const [t, format] = await Promise.all([getTranslations("social"), getFormatter()]);
  const supabase = await createClient();
  const [{ data: feed }, { data: people }, { data: blocked }, { data: shared }, { data: results }] = await Promise.all([
    supabase.rpc("friend_feed", { p_limit: 30 }),
    supabase.rpc("list_friends"),
    supabase.rpc("list_blocked"),
    supabase.from("item_members").select("item_id, role, items(title)").eq("user_id", me),
    q.length >= 2 ? supabase.rpc("search_profiles", { p_query: q }) : Promise.resolve({ data: null }),
  ]);
  const incoming = (people ?? []).filter((p) => p.relation === "incoming");
  const friends = (people ?? []).filter((p) => p.relation !== "incoming");
  const sharedItems = (shared ?? []).flatMap((s) => (s.items ? [{ id: s.item_id, title: s.items.title, role: s.role }] : []));

  return (
    <main id="main" className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6 pb-28">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>

      {incoming.length > 0 ? (
        <Section id="requests" title={t("requests")}>
          <ul className="flex flex-col gap-3">
            {incoming.map((p) => (
              <li key={p.friendship_id} className="flex items-center gap-3">
                <Avatar path={p.avatar_path} name={p.username} />
                <Link href={`/u/${p.username}` as Route} className="min-w-0 grow truncate font-medium hover:underline">
                  {who(p)}
                </Link>
                <form action={friendAction} className="flex gap-2">
                  <input type="hidden" name="friendship_id" value={p.friendship_id} />
                  <button type="submit" name="intent" value="decline" className={`${small} border border-line hover:bg-raised`}>
                    {t("decline")}
                  </button>
                  <button type="submit" name="intent" value="accept" className={`${small} bg-accent text-on-accent`}>
                    {t("accept")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section id="activity" title={t("activity")}>
        {(feed ?? []).length === 0 ? <p className="text-sm text-muted">{t("noActivity")}</p> : null}
        <ul className="flex flex-col divide-y divide-line">
          {(feed ?? []).map((f) => (
            <li key={`${f.item_id}:${f.user_id}:${f.occurrence_date}`} className="flex items-center gap-3 py-3">
              <Avatar path={f.avatar_path} name={f.username} />
              <div className="min-w-0 grow">
                <p className="text-sm">
                  <Link href={`/u/${f.username}` as Route} className="font-semibold hover:underline">
                    {who(f)}
                  </Link>{" "}
                  {f.value === null
                    ? t("did", { item: f.item_title })
                    : t("logged", { item: f.item_title, value: format.number(f.value), unit: f.unit ?? "" })}
                </p>
                <p className="text-xs text-faint">{format.relativeTime(new Date(f.at))}</p>
              </div>
              <KudosButton itemId={f.item_id} toUserId={f.user_id} occurrence={f.occurrence_date} count={f.kudos} given={f.kudoed} name={who(f)} />
            </li>
          ))}
        </ul>
      </Section>

      <Section id="add" title={t("add")}>
        <form method="get" className="flex gap-2" role="search">
          <label htmlFor="friend-search" className="sr-only">
            {t("searchLabel")}
          </label>
          <input
            id="friend-search"
            name="q"
            defaultValue={q}
            placeholder={t("searchPlaceholder")}
            autoComplete="off"
            autoCapitalize="none"
            className="h-11 min-w-0 grow rounded-xl border border-line bg-raised px-3 text-sm"
          />
          <button type="submit" className="h-11 rounded-xl bg-raised px-4 text-sm font-semibold hover:bg-overlay">
            {t("search")}
          </button>
        </form>
        {results ? (
          results.length === 0 ? (
            <p className="text-sm text-muted">{t("noResults")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {results.map((r) => (
                <li key={r.id} className="flex items-center gap-3">
                  <Avatar path={r.avatar_path} name={r.username} />
                  <Link href={`/u/${r.username}` as Route} className="min-w-0 grow truncate hover:underline">
                    <span className="font-medium">{r.display_name ?? r.username}</span> <span className="text-sm text-faint">@{r.username}</span>
                  </Link>
                  {r.relation === "none" ? (
                    <form action={friendAction}>
                      <input type="hidden" name="username" value={r.username} />
                      <button type="submit" name="intent" value="add" className={`${small} bg-accent text-on-accent`}>
                        {t("addFriend")}
                      </button>
                    </form>
                  ) : (
                    <span className="text-xs text-muted">{t(`relation_${r.relation === "friend" ? "friend" : r.relation === "outgoing" ? "outgoing" : "incoming"}`)}</span>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : null}
        <InviteLink />
      </Section>

      <Section id="friends" title={t("friends")}>
        {friends.length === 0 ? <p className="text-sm text-muted">{t("noFriends")}</p> : null}
        <ul className="flex flex-col gap-3">
          {friends.map((p) => (
            <li key={p.friendship_id} className="flex items-center gap-3">
              <Avatar path={p.avatar_path} name={p.username} />
              <Link href={`/u/${p.username}` as Route} className="min-w-0 grow truncate font-medium hover:underline">
                {who(p)}
              </Link>
              {p.relation === "outgoing" ? (
                <form action={friendAction}>
                  <input type="hidden" name="user_id" value={p.user_id} />
                  <button type="submit" name="intent" value="remove" aria-label={t("cancelLabel", { name: who(p) })} className={`${small} border border-line hover:bg-raised`}>
                    {t("cancelRequest")}
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </Section>

      {sharedItems.length > 0 ? (
        <Section id="shared" title={t("shared")}>
          <ul className="flex flex-col gap-2">
            {sharedItems.map((s) => (
              <li key={s.id}>
                <Link href={`/items/${s.id}/people` as Route} className="flex min-h-11 items-center justify-between rounded-xl bg-raised px-3 hover:bg-overlay">
                  <span className="truncate font-medium">{s.title}</span>
                  <span className="text-xs text-muted">{s.role === "owner" ? t("youOwn") : t("member")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {(blocked ?? []).length > 0 ? (
        <details className="rounded-2xl bg-surface p-5">
          <summary className="cursor-pointer font-semibold">{t("blocked")}</summary>
          <ul className="flex flex-col gap-3 pt-3">
            {(blocked ?? []).map((b) => (
              <li key={b.user_id} className="flex items-center justify-between gap-3">
                <span className="truncate">{b.display_name ?? `@${b.username}`}</span>
                <form action={friendAction}>
                  <input type="hidden" name="user_id" value={b.user_id} />
                  <button type="submit" name="intent" value="unblock" className={`${small} border border-line hover:bg-raised`}>
                    {t("unblock")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </main>
  );
}
