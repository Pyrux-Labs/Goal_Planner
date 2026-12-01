import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { TermsEn, TermsEs } from "@/components/legal/terms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal");
  return { title: t("terms") };
}

export default async function TermsPage() {
  return (await getLocale()) === "en" ? <TermsEn /> : <TermsEs />;
}
