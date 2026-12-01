import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PrivacyEn, PrivacyEs } from "@/components/legal/privacy";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal");
  return { title: t("privacy") };
}

export default async function PrivacyPage() {
  return (await getLocale()) === "en" ? <PrivacyEn /> : <PrivacyEs />;
}
