import { Temporal, fromRrule } from "@gp/core";
import type { Metadata, Route } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Users } from "lucide-react";
import { DeleteItemForm, ItemForm } from "@/components/items/item-form";
import { buttonClass } from "@/components/ui/button";
import { PageHeader, PageShell } from "@/components/ui/page";
import { isIsoDate, itemFormContext, pickString } from "@/lib/item-page";
import { getViewer } from "@/lib/profile";
import { must } from "@/lib/supabase/must";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("items");
  return { title: t("edit") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditItemPage({ params, searchParams }: PageProps<"/items/[id]">) {
  const { id: me } = await getViewer();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;
  const supabase = await createClient();
  const item = must(await supabase.from("items").select("*").eq("id", id).is("deleted_at", null).maybeSingle());
  if (!item) notFound();
  // Members of a shared item don't edit it: they see the people page.
  if (item.user_id !== me) redirect(`/items/${id}/people`);

  const occRaw = pickString(sp.occ);
  const occurrence = item.rrule !== null && isIsoDate(occRaw) ? occRaw : null;
  const [exception, reminders, context, t] = await Promise.all([
    occurrence
      ? supabase.from("item_exceptions").select("*").eq("item_id", id).eq("occurrence_date", occurrence).maybeSingle().then(must)
      : null,
    supabase.from("reminders").select("offset_minutes").eq("item_id", id).order("offset_minutes").limit(1).then(must),
    itemFormContext(),
    getTranslations("items"),
  ]);

  const start = Temporal.PlainDateTime.from(exception?.dtstart ?? item.dtstart);
  const date = occurrence !== null && exception?.dtstart == null ? occurrence : start.toPlainDate().toString();
  const kind = item.kind === "habit" || item.kind === "event" ? item.kind : "task";

  return (
    <PageShell width="medium">
      <PageHeader
        title={t("edit")}
        actions={
          <Link href={`/items/${id}/people` as Route} className={buttonClass({ variant: "secondary" })}>
            <Users className="size-4.5" strokeWidth={1.9} />
            {t("people")}
          </Link>
        }
      />
      <ItemForm
        initial={{
          id,
          occurrence,
          kind,
          title: exception?.title ?? item.title,
          date,
          time: item.all_day ? "" : start.toPlainTime().toString().slice(0, 5),
          durationMinutes: exception?.duration_minutes ?? item.duration_minutes,
          location: exception?.location ?? item.location ?? "",
          notes: exception?.notes ?? item.notes ?? "",
          goalId: item.goal_id ?? "",
          repeat: fromRrule(item.rrule),
          visibility: item.visibility === "friends" || item.visibility === "members" ? item.visibility : "private",
          reminder: reminders[0] ? String(reminders[0].offset_minutes) : "",
        }}
        goals={context.goals}
        weekdayLabels={context.weekdayLabels}
        recurring={occurrence !== null}
        cancelHref={`/?d=${date}` as Route}
      />
      <DeleteItemForm id={id} occurrence={occurrence} recurring={occurrence !== null} back={date} />
    </PageShell>
  );
}
