import "server-only";
import type { Temporal } from "@gp/core";
import { buildAgenda, type AgendaDay } from "@/lib/agenda-build";
import { readAll } from "@/lib/read-all";
import { createClient } from "@/lib/supabase/server";

const CHUNK = 150; // ids per `in.()` filter, keeps URLs short

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
}

/**
 * Days [from, to] for the signed-in user. Series are fetched a day wider on
 * each side so occurrences that cross zones still land on the right day.
 */
export async function getAgenda(
  userId: string,
  from: Temporal.PlainDate,
  to: Temporal.PlainDate,
  timeZone: string,
): Promise<AgendaDay[]> {
  const supabase = await createClient();
  const wideFrom = from.subtract({ days: 1 }).toString();
  const wideTo = to.add({ days: 1 }).toString();

  const [items, goals] = await Promise.all([
    readAll((a, b) => supabase.rpc("items_in_range", { p_from: wideFrom, p_to: wideTo }).range(a, b)),
    readAll((a, b) => supabase.from("goals").select("id, title, color").is("deleted_at", null).range(a, b)),
  ]);
  const ids = items.map((i) => i.id);

  const [exceptions, entries] = await Promise.all([
    Promise.all(
      chunks(ids).map((part) =>
        readAll((a, b) =>
          supabase
            .from("item_exceptions")
            .select("item_id, occurrence_date, cancelled, dtstart, duration_minutes, title, notes, location")
            .in("item_id", part)
            .range(a, b),
        ),
      ),
    ),
    Promise.all(
      chunks(ids).map((part) =>
        readAll((a, b) =>
          supabase
            .from("entries")
            .select("item_id, occurrence_date, status, value")
            .eq("user_id", userId)
            .in("item_id", part)
            .gte("occurrence_date", wideFrom)
            .lte("occurrence_date", wideTo)
            .range(a, b),
        ),
      ),
    ),
  ]);

  return buildAgenda({
    items,
    exceptions: exceptions.flat(),
    entries: entries.flat(),
    goals,
    from,
    to,
    timeZone,
  });
}
