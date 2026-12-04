import { parseQuickAdd, seriesEnd, type Temporal } from "@gp/core";
import type { Json } from "@gp/db";
import type { Locale } from "./i18n";
import { supabase } from "./supabase";

/** Creates an item from one line ("gym lun mie vie 19hs"), with the same parser as the web. */
export async function quickAdd(text: string, locale: Locale, date: Temporal.PlainDate, timeZone: string): Promise<void> {
  const draft = parseQuickAdd(text, { locale, today: date });
  const allDay = draft.time === null;
  const dtstart = `${draft.date.toString()}T${draft.time ? draft.time.toString({ smallestUnit: "minute" }) : "00:00"}:00`;
  const durationMinutes = draft.durationMinutes && !allDay ? draft.durationMinutes : 60; // same default as the web form
  const end =
    draft.rrule !== null && /COUNT=/.test(draft.rrule)
      ? seriesEnd({ id: "new", allDay, dtstart, tzid: timeZone, durationMinutes, rrule: draft.rrule })
      : null;
  const item: Json = {
    kind: draft.kind,
    title: draft.title,
    all_day: allDay,
    dtstart,
    tzid: timeZone,
    duration_minutes: durationMinutes,
    rrule: draft.rrule,
    ...(end === null ? {} : { series_end: end.toString() }),
  };
  const { error } = await supabase.rpc("create_item", { p_item: item });
  if (error) throw new Error(error.message);
}
