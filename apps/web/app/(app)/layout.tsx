import { todayIn } from "@gp/core";
import type { Route } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { SessionWatcher } from "@/components/account/session-watcher";
import { ClientMessages } from "@/components/client-messages";
import { OfflineSync } from "@/components/offline-sync";
import { AppFrame, type ShellNavItem } from "@/components/shell/app-frame";
import { SIDEBAR_COOKIE } from "@/components/shell/sidebar-cookie";
import { Shortcuts } from "@/components/shortcuts";
import { Avatar } from "@/components/social/avatar";
import { QuickAdd } from "@/components/today/quick-add";
import { StarField } from "@/components/ui/star-field";
import { serverEnv } from "@/lib/env";
import { getViewer } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

// Namespaces read by client components under (app), including error.tsx.
const APP_CLIENT_NAMESPACES = [
  "auth",
  "calendar",
  "connections",
  "errors",
  "goals",
  "items",
  "nav",
  "notifications",
  "onboarding",
  "quickAdd",
  "settings",
  "shell",
  "social",
  "today",
] as const;

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  // First run: profile, then the first goal and habits (app/onboarding).
  if (!viewer.profile.username || !viewer.profile.onboarded_at) redirect("/onboarding");
  const [t, locale, jar, supabase] = await Promise.all([getTranslations("nav"), getLocale(), cookies(), createClient()]);
  // Only the quick-add's goal picker uses them: no reason to lose every page if this read fails.
  const { data: goals } = await supabase.from("goals").select("id, title, color, icon").is("deleted_at", null).order("end_date").limit(50);
  const today = todayIn(viewer.profile.timezone);
  // The next two weeks open offline (the service worker caches these pages).
  const warmUrls = ["/", ...Array.from({ length: 14 }, (_, i) => `/?d=${today.add({ days: i }).toString()}`)];
  const items: ShellNavItem[] = [
    { href: "/", label: t("today"), icon: "today" },
    { href: "/calendar", label: t("calendar"), icon: "calendar" },
    { href: "/goals", label: t("goals"), icon: "goals" },
    { href: "/stats", label: t("stats"), icon: "stats" },
    { href: "/friends", label: t("friends"), icon: "friends" },
  ];
  const name = viewer.profile.display_name ?? viewer.profile.username;

  return (
    <ClientMessages namespaces={APP_CLIENT_NAMESPACES}>
      <StarField intensity="soft" />
      <AppFrame
        items={items}
        settings={{ href: "/settings", label: t("settings"), icon: "settings" }}
        initialCollapsed={jar.get(SIDEBAR_COOKIE)?.value === "collapsed"}
        accountHref={`/u/${viewer.profile.username}` as Route}
        accountLabel={t("profile")}
        account={
          <>
            <Avatar path={viewer.profile.avatar_path} name={name} />
            <span data-account-name className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-bold text-text">{name}</span>
              <span className="truncate text-xs text-faint">@{viewer.profile.username}</span>
            </span>
          </>
        }
      >
        {children}
      </AppFrame>
      <Suspense fallback={null}>
        <QuickAdd today={today.toString()} locale={locale === "en" ? "en" : "es"} goals={goals ?? []} />
        <Shortcuts today={today.toString()} />
      </Suspense>
      <OfflineSync userId={viewer.id} today={today.toString()} warmUrls={warmUrls} />
      <SessionWatcher supabaseUrl={serverEnv.supabaseUrl} supabaseKey={serverEnv.supabaseKey} />
    </ClientMessages>
  );
}
