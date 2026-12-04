import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AgendaDay, Temporal } from "@gp/core";
import { loadDay, type Profile } from "./agenda";
import { applyOps } from "./day-ops";
import { flush, pending } from "./entries";
import { isNetworkError } from "./queue-core";

const key = (userId: string, date: string) => `gp-day:${userId}:${date}`;

export interface DayResult {
  day: AgendaDay;
  /** true when the network failed and this is the last copy seen on the device. */
  offline: boolean;
}

/** Replays the queue, then loads the day; offline, falls back to the last copy of that day. */
export async function fetchDay(profile: Profile, date: Temporal.PlainDate): Promise<DayResult> {
  try {
    await flush();
    const day = await loadDay(profile, date);
    await AsyncStorage.setItem(key(profile.id, day.date), JSON.stringify(day));
    return { day: applyOps(day, await pending()), offline: false };
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    const cached = await AsyncStorage.getItem(key(profile.id, date.toString()));
    if (!cached) throw error;
    return { day: applyOps(JSON.parse(cached) as AgendaDay, await pending()), offline: true };
  }
}
