import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SessionWatcher } from "@/components/account/session-watcher";
import { serverEnv } from "@/lib/env";
import { getViewer } from "@/lib/profile";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  if (!viewer.profile.username) redirect("/onboarding");
  const t = await getTranslations("nav");
  const ts = await getTranslations("shell");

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
        <nav aria-label={t("main")} className="flex gap-1 text-sm">
          <Link href="/" className="rounded-lg px-3 py-2 text-muted hover:bg-raised hover:text-text">
            {t("today")}
          </Link>
          <Link href="/settings" className="rounded-lg px-3 py-2 text-muted hover:bg-raised hover:text-text">
            {t("settings")}
          </Link>
        </nav>
      </header>
      {children}
      <SessionWatcher supabaseUrl={serverEnv.supabaseUrl} supabaseKey={serverEnv.supabaseKey} />
    </>
  );
}
