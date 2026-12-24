import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { StarField } from "@/components/ui/star-field";
import { serverEnv } from "@/lib/env";
import { getUserId } from "@/lib/supabase/server";

/** A lost page: say so, and offer the way back (Today, or the login when signed out). */
export default async function NotFound() {
  // Builds without a database (CI, "soon" mode, Vercel previews: URL but no key) prerender this page too: no session then.
  // And when the login service fails, the signed-out version is good for everyone.
  const hasDatabase = serverEnv.supabaseUrl !== "" && serverEnv.supabaseKey !== "";
  const [t, userId] = await Promise.all([getTranslations("notFound"), hasDatabase ? getUserId().catch(() => null) : null]);
  return (
    <>
      <StarField intensity="full" />
      <main id="main" className="relative z-1 mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-6">
        <Logo size="md" />
        <h1 className="font-display text-hero font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-lg text-muted">{t("body")}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className={buttonClass({ variant: "primary", size: "lg" })}>
            {userId ? t("today") : t("home")}
          </Link>
          {userId ? null : (
            <Link href="/login" className={buttonClass({ variant: "secondary", size: "lg" })}>
              {t("login")}
            </Link>
          )}
        </div>
      </main>
    </>
  );
}
