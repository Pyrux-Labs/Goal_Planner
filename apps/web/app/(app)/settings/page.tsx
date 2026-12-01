import type { Metadata, Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { signOut } from "@/app/(auth)/actions";
import { AvatarUploader } from "@/components/account/avatar-uploader";
import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { PreferencesForm } from "@/components/account/preferences-form";
import { ProfileForm } from "@/components/account/profile-form";
import { ThemeSwitch } from "@/components/account/theme-switch";
import { CalendarFeed } from "@/components/notifications/calendar-feed";
import { PushSettings } from "@/components/notifications/push-settings";
import { serverEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/profile";
import { timeZoneOptions } from "@/lib/time-zones";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl bg-surface p-5">
      <h2 id={id} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

const linkButton = "flex h-11 items-center justify-center rounded-xl border border-line px-4 text-sm font-semibold hover:bg-raised";

export default async function SettingsPage() {
  const { id, email, profile } = await getViewer();
  const t = await getTranslations("settings");
  const ta = await getTranslations("auth");
  const tn = await getTranslations("notifications");
  const supabase = await createClient();
  const [{ count }, { data: purchases }, tp, format] = await Promise.all([
    supabase.from("calendar_feeds").select("user_id", { count: "exact", head: true }),
    supabase.from("purchases").select("id, provider, product, amount, currency, status, created_at").order("created_at", { ascending: false }),
    getTranslations("payments"),
    getFormatter(),
  ]);
  const hasFeed = (count ?? 0) > 0;
  const avatarUrl = profile.avatar_path
    ? `${serverEnv.supabaseUrl}/storage/v1/object/public/avatars/${profile.avatar_path}`
    : null;
  const initials = (profile.display_name ?? profile.username ?? email).slice(0, 2).toUpperCase();

  return (
    <main id="main" className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>

      <Section id="settings-profile" title={t("profile")}>
        <AvatarUploader
          userId={id}
          avatarUrl={avatarUrl}
          initials={initials}
          supabaseUrl={serverEnv.supabaseUrl}
          supabaseKey={serverEnv.supabaseKey}
        />
        <ProfileForm
          mode="settings"
          username={profile.username ?? ""}
          displayName={profile.display_name ?? ""}
          timezone={profile.timezone}
          weekStart={profile.week_start}
          timeZones={timeZoneOptions(profile.timezone)}
        />
      </Section>

      <Section id="settings-preferences" title={t("preferences")}>
        <ThemeSwitch />
        <PreferencesForm
          locale={profile.locale}
          quietStart={profile.quiet_start}
          quietEnd={profile.quiet_end}
          defaultVisibility={profile.default_visibility}
        />
      </Section>

      <Section id="settings-reminders" title={tn("title")}>
        <PushSettings publicKey={serverEnv.vapid?.publicKey ?? null} />
      </Section>

      <Section id="settings-feed" title={tn("feedTitle")}>
        <CalendarFeed active={hasFeed} />
      </Section>

      <Section id="settings-connections" title={t("connections")}>
        <p className="text-sm text-muted">{t("connectionsBody")}</p>
        <Link href={"/settings/connections" as Route} className={linkButton}>
          {t("connections")}
        </Link>
      </Section>

      <Section id="settings-purchases" title={tp("title")}>
        {(purchases ?? []).length === 0 ? <p className="text-sm text-muted">{tp("none")}</p> : null}
        <ul className="flex flex-col gap-2">
          {(purchases ?? []).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
              <span>
                <span className="block font-medium">{p.product === "annual_stats" ? tp("annual_stats") : p.product}</span>
                <span className="text-xs text-faint">
                  {format.dateTime(new Date(p.created_at), { dateStyle: "medium" })}
                  {p.amount !== null && p.currency ? ` · ${format.number(p.amount, { style: "currency", currency: p.currency })}` : ""}
                </span>
              </span>
              <span className="text-xs font-semibold">
                {p.status === "paid" ? tp("status_paid") : p.status === "refunded" ? tp("status_refunded") : tp("status_pending")}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-faint">{tp("restore")}</p>
      </Section>

      <Section id="settings-data" title={t("data")}>
        <div className="flex flex-col gap-3 sm:flex-row">
          <a href="/api/export?format=json" download className={linkButton}>
            {t("exportJson")}
          </a>
          <a href="/api/export?format=ics" download className={linkButton}>
            {t("exportIcs")}
          </a>
        </div>
      </Section>

      <Section id="settings-account" title={t("account")}>
        <p className="text-sm text-muted">{t("signedInAs", { email })}</p>
        <form action={signOut}>
          <button type="submit" className={`${linkButton} w-full`}>
            {ta("signOut")}
          </button>
        </form>
        <div className="border-t border-line pt-5">
          <h3 className="font-semibold text-accent-text">{t("deleteTitle")}</h3>
          <p className="mb-4 mt-1 text-sm text-muted">{t("deleteBody")}</p>
          <DeleteAccountForm />
        </div>
      </Section>
    </main>
  );
}
