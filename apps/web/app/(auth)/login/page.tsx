import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/auth/login-form";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { asErrorKey } from "@/lib/auth-errors";
import { safeNext } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("loginTitle") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const t = await getTranslations("auth");

  return (
    <>
      <h1 className="mb-6 font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{t("loginTitle")}</h1>
      <LoginForm next={next} initialError={asErrorKey(params.error)} />
      <OAuthButtons next={next} />
      <div className="mt-8 flex flex-col gap-3 text-sm text-muted">
        <Link href="/forgot" className="w-fit underline decoration-ghost underline-offset-4 hover:text-text">
          {t("forgotLink")}
        </Link>
        <p>
          {t.rich("noAccount", {
            link: (chunks) => (
              <Link href="/signup" className="font-semibold text-accent-text underline-offset-4 hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
    </>
  );
}
