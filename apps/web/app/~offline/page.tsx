import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shell");
  return { title: t("offline") };
}

/** Shown by the service worker for pages that were never cached. */
export default async function OfflinePage() {
  const t = await getTranslations("shell");
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-2xl font-bold">{t("offline")}</h1>
      <p className="text-sm text-muted">{t("offlineBody")}</p>
      <Link href="/" className="mt-2 flex h-11 items-center rounded-control bg-ember px-5 text-sm font-semibold text-on-accent shadow-panel transition-[filter] hover:brightness-110">
        {t("retry")}
      </Link>
    </main>
  );
}
