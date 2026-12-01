import { fromRrule, todayIn } from "@gp/core";
import type { Metadata, Route } from "next";
import { getTranslations } from "next-intl/server";
import { ItemForm } from "@/components/items/item-form";
import { isIsoDate, itemFormContext, pickString } from "@/lib/item-page";
import { getViewer } from "@/lib/profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("items");
  return { title: t("new") };
}

export default async function NewItemPage({ searchParams }: PageProps<"/items/new">) {
  const { profile } = await getViewer();
  const sp = await searchParams;
  const t = await getTranslations("items");
  const { goals, weekdayLabels } = await itemFormContext();
  const kindRaw = pickString(sp.kind);
  const kind = kindRaw === "habit" || kindRaw === "event" ? kindRaw : "task";
  const dateRaw = pickString(sp.date);
  const date = isIsoDate(dateRaw) ? dateRaw : todayIn(profile.timezone).toString();
  // Events start with a time; tasks and habits all day.
  const time = pickString(sp.time) ?? (kind === "event" ? "09:00" : "");
  const rrule = pickString(sp.rrule) ?? null;
  const goalRaw = pickString(sp.goal);

  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-28">
      <h1 className="text-[28px] font-bold tracking-tight">{t("new")}</h1>
      <ItemForm
        initial={{
          id: null,
          occurrence: null,
          kind,
          title: pickString(sp.title) ?? "",
          date,
          time: /^\d{2}:\d{2}$/.test(time) ? time : "",
          durationMinutes: 60,
          location: "",
          notes: "",
          goalId: goals.some((g) => g.id === goalRaw) ? (goalRaw ?? "") : "",
          // A habit is something you repeat: daily unless the link says otherwise.
          repeat: rrule === null && kind === "habit" ? { kind: "daily", interval: 1, count: null } : fromRrule(rrule),
          measure: "check",
          unit: "",
          dailyTarget: "",
          targetOp: "gte",
          visibility: profile.default_visibility === "friends" || profile.default_visibility === "members" ? profile.default_visibility : "private",
          reminder: "60",
        }}
        goals={goals}
        weekdayLabels={weekdayLabels}
        recurring={false}
        cancelHref={`/?d=${date}` as Route}
      />
    </main>
  );
}
