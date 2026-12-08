import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ForgotForm } from "@/components/auth/forgot-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("forgotTitle") };
}

export default async function ForgotPage() {
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="mb-3 font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{t("forgotTitle")}</h1>
      <p className="mb-6 text-muted">{t("forgotBody")}</p>
      <ForgotForm />
      <Link href="/login" className="mt-8 w-fit text-sm text-muted underline decoration-ghost underline-offset-4 hover:text-text">
        {t("back")}
      </Link>
    </>
  );
}
