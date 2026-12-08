import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { SignupForm } from "@/components/auth/signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("signupTitle") };
}

const linkClass = "underline decoration-ghost underline-offset-4 hover:text-text";

export default async function SignupPage() {
  const t = await getTranslations("auth");

  return (
    <>
      <h1 className="mb-6 font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{t("signupTitle")}</h1>
      <SignupForm />
      <OAuthButtons next="/" />
      <p className="mt-6 text-xs leading-relaxed text-faint">
        {t.rich("signupLegal", {
          terms: (chunks) => (
            <Link href="/legal/terms" className={linkClass}>
              {chunks}
            </Link>
          ),
          privacy: (chunks) => (
            <Link href="/legal/privacy" className={linkClass}>
              {chunks}
            </Link>
          ),
        })}
      </p>
      <p className="mt-6 text-sm text-muted">
        {t.rich("haveAccount", {
          link: (chunks) => (
            <Link href="/login" className="font-semibold text-accent-text underline-offset-4 hover:underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </>
  );
}
