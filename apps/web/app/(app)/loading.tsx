import { getTranslations } from "next-intl/server";

export default async function Loading() {
  const t = await getTranslations("today");
  return (
    <main id="main" aria-busy="true" className="mx-auto flex w-full max-w-xl flex-col gap-3 px-3 pt-2">
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <div className="h-9 w-40 animate-pulse rounded-lg bg-surface motion-reduce:animate-none" />
      <div className="h-[68px] animate-pulse rounded-[14px] bg-surface motion-reduce:animate-none" />
      <div className="h-80 animate-pulse rounded-[22px] bg-surface motion-reduce:animate-none" />
    </main>
  );
}
