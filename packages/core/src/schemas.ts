import { z } from "zod";
import { isValidTimeZone } from "./dates";

/**
 * Input schemas shared by Server Actions, the REST API and MCP. They mirror
 * the payloads of the Postgres domain functions (snake_case keys), and the
 * database re-validates everything with CHECK constraints and RLS.
 */

const isoDate = z.iso.date();
const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "Expected local date-time YYYY-MM-DDTHH:mm[:ss]");

export const RRULE_PATTERN = /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Za-z0-9,+:-]+)*$/;

export const itemKind = z.enum(["task", "habit", "event"]);
export const visibility = z.enum(["private", "friends", "members"]);
export const scope = z.enum(["all", "this", "following"]);
export const timeZone = z.string().refine(isValidTimeZone, "Unknown time zone");

const itemFields = {
  goal_id: z.uuid().nullable(),
  kind: itemKind,
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(5000).nullable(),
  location: z.string().max(500).nullable(),
  color: z.string().max(32).nullable(),
  all_day: z.boolean(),
  dtstart: z.union([isoDate, localDateTime]),
  tzid: timeZone,
  duration_minutes: z.int().min(0).max(525600),
  rrule: z.string().max(500).regex(RRULE_PATTERN).nullable(),
  series_end: isoDate.nullable(),
  measure: z.enum(["check", "value"]),
  unit: z.string().max(20).nullable(),
  daily_target: z.number().positive().nullable(),
  target_op: z.enum(["gte", "lte"]),
  visibility,
};

export const itemCreate = z
  .object(itemFields)
  .partial()
  .required({ kind: true, title: true, dtstart: true })
  .strict()
  .refine((v) => v.measure !== "value" || v.kind === "habit", {
    error: "Only habits can be measured with a value",
    path: ["measure"],
  });
export type ItemCreate = z.infer<typeof itemCreate>;

export const itemPatch = z.object(itemFields).partial().strict();
export type ItemPatch = z.infer<typeof itemPatch>;

/** Fields that can be overridden for a single occurrence. */
export const occurrencePatch = z
  .object({
    title: itemFields.title,
    notes: itemFields.notes,
    location: itemFields.location,
    dtstart: localDateTime,
    duration_minutes: itemFields.duration_minutes,
  })
  .partial()
  .strict();

export const entryStatus = z.enum(["done", "undone", "skipped"]);

export const setEntry = z.object({
  item_id: z.uuid(),
  occurrence: isoDate,
  status: entryStatus,
  value: z.number().min(-1e9).max(1e9).nullable().optional(),
  note: z.string().max(1000).nullable().optional(),
});

export const goalFields = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(5000).nullable(),
    color: z.string().max(32).nullable(),
    category: z.string().max(40).nullable(),
    start_date: isoDate,
    end_date: isoDate,
    metric_item_id: z.uuid().nullable(),
    target_value: z.number().nullable(),
    direction: z.enum(["increase", "decrease"]).nullable(),
  })
  .strict();

export const goalCreate = goalFields
  .partial()
  .required({ title: true, start_date: true, end_date: true })
  .refine((g) => g.end_date >= g.start_date, { error: "end_date must not be before start_date", path: ["end_date"] });
export type GoalCreate = z.infer<typeof goalCreate>;

export const goalPatch = goalFields.partial();

/** Every domain write returns the action id that undo() takes. */
export const actionResult = z.object({ action_id: z.number().int() });

// ---------------------------------------------------------------- profiles

export const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;
export const username = z.string().trim().toLowerCase().regex(USERNAME_PATTERN);
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/);

export const profilePatch = z
  .object({
    username,
    display_name: z.string().trim().max(80).nullable(),
    timezone: timeZone,
    locale: z.enum(["es", "en"]),
    week_start: z.union([z.literal(1), z.literal(7)]),
    quiet_start: timeOfDay,
    quiet_end: timeOfDay,
    default_visibility: visibility,
  })
  .partial()
  .strict();
export type ProfilePatch = z.infer<typeof profilePatch>;
