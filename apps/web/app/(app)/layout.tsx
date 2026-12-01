import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { todayIn } from "@gp/core";
import { SessionWatcher } from "@/components/account/session-watcher";
import { NavLinks, type NavItem } from "@/components/nav-links";
import { OfflineSync } from "@/components/offline-sync";
import { Shortcuts } from "@/components/shortcuts";
import { serverEnv } from "@/lib/env";
import { getViewer } from "@/lib/profile";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  if (!viewer.profile.username) redirect("/onboarding");
  const t = await getTranslations("nav");
  const ts = await getTranslations("shell");
  const today = todayIn(viewer.profile.timezone);
  // The next two weeks open offline (the service worker caches these pages).
  const warmUrls = ["/", ...Array.from({ length: 14 }, (_, i) => `/?d=${today.add({ days: i }).toString()}`)];
  const items: NavItem[] = [
    { href: "/", label: t("today"), icon: "M4 7h14M4 7v10a1 1 0 001 1h12a1 1 0 001-1V7M4 7l1-3h12l1 3M9 12h4" },
    { href: "/calendar", label: t("calendar"), icon: "M4 6h14v12H4zM4 10h14M8 3v4M14 3v4" },
    { href: "/goals", label: t("goals"), icon: "M11 3a8 8 0 108 8M11 7a4 4 0 104 4M11 11l7-7" },
    { href: "/stats", label: t("stats"), icon: "M5 18V11M11 18V5M17 18v-9" },
    { href: "/settings", label: t("settings"), icon: "M11 14a3 3 0 100-6 3 3 0 000 6zM4 11h1.5M16.5 11H18M11 4v1.5M11 16.5V18M6 6l1 1M15 15l1 1M6 16l1-1M15 7l1-1" },
  ];

  return (
    <>
      <a
        href="#main"
        className="sr-only bg-raised text-text focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-10 focus:rounded-lg focus:px-3 focus:py-2"
      >
        {ts("skip")}
      </a>
      <header className="mx-auto flex max-w-xl items-center justify-between px-4 pt-4">
        <span className="text-sm font-semibold text-gold">Goal Planner</span>
        <nav aria-label={t("main")} className="hidden gap-1 text-sm sm:flex">
          <NavLinks items={items} variant="top" />
        </nav>
      </header>
      {children}
      <nav
        aria-label={t("main")}
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-bg px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom),12px)] sm:hidden"
      >
        <NavLinks items={items} variant="tabs" />
      </nav>
      <Suspense fallback={null}>
        <Shortcuts today={today.toString()} />
      </Suspense>
      <OfflineSync today={today.toString()} warmUrls={warmUrls} />
      <SessionWatcher supabaseUrl={serverEnv.supabaseUrl} supabaseKey={serverEnv.supabaseKey} />
    </>
  );
}
