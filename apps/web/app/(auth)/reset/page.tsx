import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { ResetForm } from "@/components/auth/reset-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("resetTitle") };
}

export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : "";
  if (!email) redirect("/forgot");
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="mb-3 font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{t("resetTitle")}</h1>
      <p className="mb-6 text-muted">{t("verifyBody", { email })}</p>
      <ResetForm email={email} />
    </>
  );
}
