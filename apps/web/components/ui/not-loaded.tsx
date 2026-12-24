import { getTranslations } from "next-intl/server";

/** In place of a section whose read failed, so the rest of the page still works. */
export async function NotLoaded() {
  const t = await getTranslations("errors");
  return <p className="text-sm text-muted">{t("not_loaded")}</p>;
}
