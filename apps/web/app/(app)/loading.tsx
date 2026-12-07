import { getTranslations } from "next-intl/server";
import { PageShell } from "@/components/ui/page";

export default async function Loading() {
  const t = await getTranslations("today");
  const block = "animate-pulse rounded-panel bg-surface motion-reduce:animate-none";
  return (
    <PageShell>
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <div className={`h-12 w-56 ${block}`} />
      <div className={`h-20 ${block}`} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className={`h-96 ${block}`} />
        <div className={`h-72 ${block}`} />
      </div>
    </PageShell>
  );
}
