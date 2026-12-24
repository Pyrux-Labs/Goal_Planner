import type { Metadata, Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { hashFeedToken } from "@/lib/feed-token";
import { getViewer } from "@/lib/profile";
import { acceptInvite } from "@/lib/social-actions";
import { must } from "@/lib/supabase/must";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("social");
  return { title: t("inviteTitle") };
}

const preview = z.object({
  kind: z.enum(["friend", "item"]),
  inviter_username: z.string(),
  inviter_name: z.string(),
  item_title: z.string().nullable(),
  own: z.boolean(),
});

export default async function InvitePage({ params, searchParams }: PageProps<"/invite/[token]">) {
  await getViewer();
  const { token } = await params;
  const failed = (await searchParams).error !== undefined;
  const t = await getTranslations("social");
  const supabase = await createClient();
  const data = /^[\w-]{20,40}$/.test(token) ? must(await supabase.rpc("invite_preview", { p_token_hash: hashFeedToken(token) })) : null;
  const p = preview.safeParse(data);

  return (
    <main id="main" className="mx-auto flex max-w-md flex-col gap-4 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">
        {p.success ? (p.data.kind === "friend" ? t("inviteFriendHeading", { name: p.data.inviter_name }) : t("inviteItemHeading", { name: p.data.inviter_name, item: p.data.item_title ?? "" })) : t("inviteTitle")}
      </h1>
      {!p.success || failed ? (
        <>
          <p className="text-sm text-muted">{t("inviteInvalid")}</p>
          <Link href={"/friends" as Route} className="font-semibold text-accent-text">
            {t("title")}
          </Link>
        </>
      ) : p.data.own ? (
        <p className="text-sm text-muted">{t("inviteOwn")}</p>
      ) : (
        <>
          <p className="text-sm text-muted">{p.data.kind === "friend" ? t("inviteFriendBody") : t("inviteItemBody")}</p>
          <form action={acceptInvite}>
            <input type="hidden" name="token" value={token} />
            <button type="submit" className="h-11 w-full rounded-control bg-ember text-sm font-semibold text-on-accent shadow-panel transition-[filter] hover:brightness-110">
              {t("join")}
            </button>
          </form>
        </>
      )}
    </main>
  );
}
