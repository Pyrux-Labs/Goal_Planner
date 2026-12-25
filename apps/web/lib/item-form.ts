import {
  Temporal,
  WEEKDAYS,
  parseDate,
  rruleFrom,
  schemas,
  seriesEnd,
  shiftByDay,
  toRrule,
  type Repeat,
  type Series,
  type Weekday,
} from "@gp/core";
import type { ItemRow, Json } from "@gp/db";

type Payload = Record<string, Json>;
import type { ErrorKey } from "@/lib/auth-errors";

/**
 * Item form ⇄ domain-function payloads. Pure (no I/O) so the scope rules
 * ("this / following / all") are unit tested.
 */

export type Scope = "all" | "this" | "following";

type Visibility = "private" | "friends" | "members";
const VISIBILITIES: readonly Visibility[] = ["private", "friends", "members"];
const asVisibility = (v: string): Visibility => VISIBILITIES.find((x) => x === v) ?? "private";

export interface ItemFormValues {
  kind: "task" | "habit" | "event";
  title: string;
  date: string;
  /** "HH:mm", null = all day */
  time: string | null;
  durationMinutes: number;
  location: string | null;
  notes: string | null;
  goalId: string | null;
  repeat: Repeat;
  visibility: Visibility;
  /** Minutes before; null = none, undefined = leave as is */
  reminder: number | null | undefined;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; fields: Partial<Record<string, ErrorKey>> };

const str = (fd: FormData, key: string): string => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const orNull = (v: string): string | null => (v === "" ? null : v);
const int = (v: string, fallback: number): number => {
  const n = Number(v);
  return v !== "" && Number.isInteger(n) ? n : fallback;
};

export function parseItemForm(fd: FormData): Parsed<ItemFormValues> {
  const fields: Partial<Record<string, ErrorKey>> = {};
  const kindRaw = str(fd, "kind");
  const kind = kindRaw === "habit" || kindRaw === "event" ? kindRaw : "task";
  const title = str(fd, "title");
  if (title === "" || title.length > 200) fields.title = "required";

  const date = str(fd, "date");
  try {
    parseDate(date);
  } catch {
    fields.date = "invalid";
  }
  const timeRaw = str(fd, "time");
  const time = fd.get("all_day") === "on" || timeRaw === "" ? null : timeRaw;
  if (time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fields.time = "invalid";

  const durationMinutes = time === null ? 0 : int(str(fd, "duration"), 60);
  if (durationMinutes < 0 || durationMinutes > 525600) fields.duration = "invalid";

  const repeatKind = str(fd, "repeat");
  const interval = Math.max(1, int(str(fd, "interval"), 1));
  const countRaw = str(fd, "count");
  const count = countRaw === "" ? null : int(countRaw, -1);
  if (count !== null && (count < 1 || count > 999)) fields.count = "invalid";
  const days = fd.getAll("days").filter((d): d is Weekday => (WEEKDAYS as readonly unknown[]).includes(d));
  let repeat: Repeat;
  switch (repeatKind) {
    case "daily":
    case "monthly":
    case "yearly":
      repeat = { kind: repeatKind, interval, count };
      break;
    case "weekly":
      repeat = { kind: "weekly", interval, days, count };
      break;
    case "custom":
      repeat = { kind: "custom", rrule: str(fd, "rrule") };
      if (!schemas.isRrule(toRrule(repeat) ?? "")) fields.rrule = "invalid";
      break;
    default:
      repeat = { kind: "none" };
  }

  if (Object.keys(fields).length === 0 && countEnd(localStart(date, time), time === null, "UTC", durationMinutes, toRrule(repeat)) === null) {
    fields[repeat.kind === "custom" ? "rrule" : "count"] = "invalid";
  }

  const reminderRaw = fd.get("reminder");
  const reminder =
    typeof reminderRaw !== "string" ? undefined : reminderRaw === "" ? null : int(reminderRaw, 60);

  if (Object.keys(fields).length > 0) return { ok: false, fields };
  return {
    ok: true,
    value: {
      kind,
      title,
      date,
      time,
      durationMinutes,
      location: orNull(str(fd, "location")),
      notes: orNull(str(fd, "notes")),
      goalId: orNull(str(fd, "goal_id")),
      repeat,
      visibility: asVisibility(str(fd, "visibility")),
      reminder,
    },
  };
}

const localStart = (date: string, time: string | null) => `${date}T${time ?? "00:00"}:00`;

/**
 * The last day of a rule with COUNT, which the database can't work out. null
 * when nobody can ("5 times, every February 31st"): that isn't saved.
 */
export function countEnd(
  dtstart: string,
  allDay: boolean,
  tzid: string,
  durationMinutes: number,
  rrule: string | null,
): { series_end?: string } | null {
  if (rrule === null || !/COUNT=/.test(rrule)) return {};
  try {
    const end = seriesEnd({ id: "new", allDay, dtstart, tzid, durationMinutes, rrule });
    return end === null ? {} : { series_end: end.toString() };
  } catch {
    return null;
  }
}

/** The series fields a change needs (the API passes rows it read itself). */
export type MovableItem = Pick<ItemRow, "id" | "all_day" | "dtstart" | "tzid" | "duration_minutes" | "rrule">;

const seriesOf = (i: MovableItem): Series => ({
  id: i.id,
  allDay: i.all_day,
  dtstart: i.dtstart,
  tzid: i.tzid,
  durationMinutes: i.duration_minutes,
  rrule: i.rrule,
});

/**
 * `countEnd` for a patch as the API gets it. It reads the scope the way
 * update_item does: a one-off changes whole, and so does a series from its
 * first day on.
 */
export function patchEnd(old: MovableItem, patch: schemas.ItemPatch, scope: Scope, occurrence: string | null): ReturnType<typeof countEnd> {
  if (old.rrule !== null && scope === "this") return {};
  const start = Temporal.PlainDateTime.from(old.dtstart);
  const splits = old.rrule !== null && scope === "following" && occurrence !== null && occurrence > start.toPlainDate().toString();
  // How many are left is for the caller to say: the database refuses a COUNT split without its rule.
  if (splits && patch.rrule === undefined) return {};

  let dtstart = splits ? localStart(occurrence, start.toPlainTime().toString().slice(0, 5)) : old.dtstart;
  if (patch.dtstart !== undefined) dtstart = patch.dtstart.length === 10 ? localStart(patch.dtstart, null) : patch.dtstart;
  return countEnd(
    dtstart,
    patch.all_day ?? old.all_day,
    patch.tzid ?? old.tzid,
    patch.duration_minutes ?? old.duration_minutes,
    patch.rrule === undefined ? old.rrule : patch.rrule,
  );
}

/** What is left of a rule from a day on. Nobody can tell for a COUNT that never ends (see `countEnd`). */
function rruleLeft(old: MovableItem, occurrence: string): { ok: true; rrule: string } | { ok: false; error: ErrorKey } {
  try {
    const rrule = rruleFrom(seriesOf(old), parseDate(occurrence));
    return rrule === null ? { ok: false, error: "nothing_left" } : { ok: true, rrule };
  } catch {
    return { ok: false, error: "invalid" };
  }
}

/** Payload for create_item. */
export function createPayload(v: ItemFormValues, tzid: string): Payload {
  const dtstart = localStart(v.date, v.time);
  const rrule = toRrule(v.repeat);
  return {
    kind: v.kind,
    title: v.title,
    all_day: v.time === null,
    dtstart,
    tzid,
    duration_minutes: v.durationMinutes,
    rrule,
    ...countEnd(dtstart, v.time === null, tzid, v.durationMinutes, rrule),
    location: v.location,
    notes: v.notes,
    goal_id: v.goalId,
    visibility: v.visibility,
  };
}

export type UpdatePlan =
  | { ok: true; scope: Scope; occurrence: string | null; patch: Payload }
  | { ok: false; error: ErrorKey };

/**
 * Patch for update_item. The form shows the occurrence's date; for "all" a
 * moved date shifts the whole series by the same number of days, and for
 * "following" a COUNT rule keeps only the repetitions still ahead.
 */
export function updatePlan(v: ItemFormValues, old: ItemRow, scope: Scope, occurrence: string | null): UpdatePlan {
  const recurring = old.rrule !== null && occurrence !== null;
  const effective: Scope = recurring ? scope : "all";

  if (effective === "this") {
    return {
      ok: true,
      scope: "this",
      occurrence,
      patch: {
        title: v.title,
        notes: v.notes,
        location: v.location,
        dtstart: localStart(v.date, v.time),
        duration_minutes: v.durationMinutes,
      },
    };
  }

  let dtstart = localStart(v.date, v.time);
  if (effective === "all" && recurring) {
    const shift = parseDate(occurrence).until(parseDate(v.date)).days;
    const first = Temporal.PlainDateTime.from(old.dtstart).toPlainDate().add({ days: shift });
    dtstart = localStart(first.toString(), v.time);
  }

  let rrule = toRrule(v.repeat);
  if (effective === "following" && occurrence !== null && rrule === old.rrule && rrule !== null) {
    const left = rruleLeft(old, occurrence);
    if (!left.ok) return left;
    rrule = left.rrule;
  }

  const end = countEnd(dtstart, v.time === null, old.tzid, v.durationMinutes, rrule);
  if (end === null) return { ok: false, error: "invalid" };

  return {
    ok: true,
    scope: effective,
    occurrence: effective === "all" ? null : occurrence,
    patch: {
      kind: v.kind,
      title: v.title,
      all_day: v.time === null,
      dtstart,
      duration_minutes: v.durationMinutes,
      rrule,
      ...end,
      location: v.location,
      notes: v.notes,
      goal_id: v.goalId,
      visibility: v.visibility,
    },
  };
}

/**
 * Patch for dragging an occurrence to `date` (and `time`, undefined = keep
 * it). "all" shifts the series start and its weekdays by the same number of
 * days; "following" starts a new series there with the repetitions left.
 */
export function movePlan(
  old: MovableItem,
  occurrence: string,
  date: string,
  time: string | null | undefined,
  scope: Scope,
): UpdatePlan {
  const start = Temporal.PlainDateTime.from(old.dtstart);
  const keptTime = old.all_day ? null : start.toPlainTime().toString().slice(0, 5);
  const newTime = time === undefined ? keptTime : time;
  const allDay = newTime === null;
  const delta = parseDate(occurrence).until(parseDate(date)).days;
  const effective: Scope = old.rrule === null ? "all" : scope;

  if (effective === "this") {
    return { ok: true, scope: "this", occurrence, patch: { dtstart: localStart(date, newTime) } };
  }

  let rrule = old.rrule;
  let dtstart: string;
  if (effective === "all") {
    dtstart = localStart(start.toPlainDate().add({ days: delta }).toString(), newTime);
  } else {
    const left = rruleLeft(old, occurrence);
    if (!left.ok) return left;
    rrule = left.rrule;
    dtstart = localStart(date, newTime);
  }
  rrule = shiftByDay(rrule, delta);
  const end = countEnd(dtstart, allDay, old.tzid, old.duration_minutes, rrule);
  if (end === null) return { ok: false, error: "invalid" };

  return {
    ok: true,
    scope: effective,
    occurrence: effective === "all" ? null : occurrence,
    patch: {
      dtstart,
      all_day: allDay,
      ...(rrule === null ? {} : { rrule }),
      ...end,
    },
  };
}
