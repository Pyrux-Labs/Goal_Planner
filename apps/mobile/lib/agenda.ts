import { buildAgenda, todayIn, type AgendaDay, type Temporal } from "@gp/core";
import { readAll } from "./read-all";
import { supabase } from "./supabase";

const CHUNK = 150; // ids per `in.()` filter, keeps URLs short

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
}

export interface Profile {
  id: string;
  username: string | null;
  displayName: string | null;
  timeZone: string;
  weekStart: number;
}

export async function loadProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, timezone, week_start")
    .eq("id", userId)
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, username: data.username, displayName: data.display_name, timeZone: data.timezone, weekStart: data.week_start };
}

export function today(profile: Profile): Temporal.PlainDate {
  return todayIn(profile.timeZone);
}

/** Days from `from` to `to` for the signed-in user: same queries and the same pure builder as the web. */
export async function loadRange(profile: Profile, from: Temporal.PlainDate, to: Temporal.PlainDate): Promise<AgendaDay[]> {
  // One day of margin on each side: an item's local day can fall on the next or previous UTC day.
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
            .eq("user_id", profile.id)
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
    timeZone: profile.timeZone,
  });
}

/** One day for the signed-in user. */
export async function loadDay(profile: Profile, day: Temporal.PlainDate): Promise<AgendaDay> {
  const [result] = await loadRange(profile, day, day);
  if (!result) throw new Error("empty agenda");
  return result;
}
