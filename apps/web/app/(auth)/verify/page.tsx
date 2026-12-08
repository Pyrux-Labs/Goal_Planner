import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { VerifyForm } from "@/components/auth/verify-form";
import { safeNext } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("verifyTitle") };
}

export default async function VerifyPage({ searchParams }: PageProps<"/verify">) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : "";
  if (!email) redirect("/signup");
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const t = await getTranslations("auth");

  return (
    <>
      <h1 className="mb-3 font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{t("verifyTitle")}</h1>
      <p className="mb-6 text-muted">{t("verifyBody", { email })}</p>
      <VerifyForm email={email} next={next} />
    </>
  );
}
