import type { Metadata, Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DomainError } from "@gp/db";
import { z } from "zod";
import { Avatar } from "@/components/social/avatar";
import { getViewer } from "@/lib/profile";
import { friendAction } from "@/lib/social-actions";
import { createClient } from "@/lib/supabase/server";
import { ChevronLeft } from "lucide-react";
import { PageShell } from "@/components/ui/page";

const card = z.object({
  id: z.string(),
  username: z.string(),
  display_name: z.string().nullable(),
  avatar_path: z.string().nullable(),
  relation: z.enum(["self", "friend", "outgoing", "incoming", "none"]),
  friendship_id: z.string().nullable(),
  friends: z.number(),
  items: z.array(z.object({ id: z.string(), title: z.string(), kind: z.string(), done_30d: z.number() })),
});

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  return { title: `@${(await params).username}` };
}

const button = "h-11 rounded-control px-4 text-sm font-semibold";

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  await getViewer();
  const { username } = await params;
  if (!/^[a-z0-9_]{3,30}$/i.test(username)) notFound();
  const t = await getTranslations("social");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("profile_card", { p_username: username });
  if (error && error.code !== DomainError.notFound) throw new Error(error.message);
  const parsed = card.safeParse(data);
  if (!parsed.success) notFound();
  const p = parsed.data;
  const name = p.display_name ?? `@${p.username}`;

  return (
    <PageShell width="medium">
      <Link href={"/friends" as Route} className="-mb-3 flex w-fit items-center gap-1 text-sm font-semibold text-muted hover:text-text">
        <ChevronLeft className="size-4" strokeWidth={2} />
        {t("back")}
      </Link>
      <div className="flex items-center gap-5">
        <Avatar path={p.avatar_path} name={p.username} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate font-display text-title font-semibold tracking-tight">{name}</h1>
          <p className="text-sm text-muted">
            @{p.username} · {t("friendsCount", { count: p.friends })}
          </p>
        </div>
      </div>

      {p.relation === "self" ? null : (
        <form action={friendAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="user_id" value={p.id} />
          <input type="hidden" name="username" value={p.username} />
          {p.friendship_id ? <input type="hidden" name="friendship_id" value={p.friendship_id} /> : null}
          {p.relation === "none" ? (
            <button type="submit" name="intent" value="add" className={`${button} bg-ember text-on-accent shadow-panel transition-[filter] hover:brightness-110`}>
              {t("addFriend")}
            </button>
          ) : null}
          {p.relation === "incoming" ? (
            <button type="submit" name="intent" value="accept" className={`${button} bg-ember text-on-accent shadow-panel transition-[filter] hover:brightness-110`}>
              {t("accept")}
            </button>
          ) : null}
          {p.relation === "outgoing" ? (
            <button type="submit" name="intent" value="remove" className={`${button} border border-line hover:bg-raised`}>
              {t("cancelRequest")}
            </button>
          ) : null}
          {p.relation === "friend" ? (
            <button type="submit" name="intent" value="remove" className={`${button} border border-line hover:bg-raised`}>
              {t("unfriend")}
            </button>
          ) : null}
          <button type="submit" name="intent" value="block" className={`${button} text-muted hover:bg-raised hover:text-text`}>
            {t("block")}
          </button>
          {p.relation === "friend" ? <p className="w-full text-xs text-faint">{t("unfriendHint")}</p> : null}
        </form>
      )}

      <section aria-labelledby="profile-items" className="flex flex-col gap-3 rounded-panel bg-surface p-5">
        <h2 id="profile-items" className="text-lg font-semibold">
          {t("profileItems")}
        </h2>
        {p.items.length === 0 ? (
          <p className="text-sm text-muted">{p.relation === "friend" || p.relation === "self" ? t("profileNothing") : t("profileFriendsOnly")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {p.items.map((i) => (
              <li key={i.id} className="flex min-h-11 items-center justify-between rounded-control bg-raised px-3">
                <span className="truncate font-medium">{i.title}</span>
                <span className="text-xs text-muted">{t("done30", { count: i.done_30d })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageShell>
  );
}
