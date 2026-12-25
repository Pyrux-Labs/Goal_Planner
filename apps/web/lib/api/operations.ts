import "server-only";
import { buildAgenda, Temporal, parseQuickAdd, schemas, todayIn } from "@gp/core";
import type { EntryRow, GoalRow, ItemExceptionRow, ItemRow, Json } from "@gp/db";
import { z } from "zod";
import { countEnd, movePlan, patchEnd, type MovableItem } from "@/lib/item-form";
import { ApiError, fromDbError } from "./errors";
import { asPrincipal, type Principal } from "./principal";

/**
 * Every API capability, once: the REST routes and the MCP tools are both
 * thin adapters over this list, and OpenAPI is generated from the same
 * Zod schemas.
 */

const date = z.iso.date();
const id = z.uuid();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:mm");
const movable: z.ZodType<MovableItem> = z.object({
  id: z.string(),
  all_day: z.boolean(),
  dtstart: z.string(),
  tzid: z.string(),
  duration_minutes: z.number(),
  rrule: z.string().nullable(),
});

export interface Operation<I extends z.ZodType = z.ZodType> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: I;
  run: (p: Principal, input: z.output<I>, idempotencyKey?: string) => Promise<unknown>;
}

const op = <I extends z.ZodType>(o: Operation<I>): Operation<I> => o;

async function call(p: Principal, fn: string, args: Record<string, unknown>, idempotencyKey?: string): Promise<Json> {
  const { data, error } = await asPrincipal(p, fn, args, idempotencyKey);
  if (error) throw fromDbError(error);
  return data;
}

/** The item as it is now, for changes that depend on its schedule. */
async function readMovable(p: Principal, itemId: string): Promise<MovableItem> {
  const row = movable.safeParse(await call(p, "get_item", { id: itemId }));
  if (!row.success) throw new ApiError(404, "not_found");
  return row.data;
}

/** Patch fields that can move the end of a series. */
const SCHEDULE = ["all_day", "dtstart", "tzid", "duration_minutes", "rrule", "series_end"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Item fields an API caller can set. tzid defaults to the user's zone. */
const itemInput = schemas.itemCreate.and(z.object({ tzid: schemas.timeZone.optional() }));

const agendaInput = z
  .object({
    from: date.describe("First day (YYYY-MM-DD), in the user's time zone"),
    to: date.describe("Last day, inclusive; at most 62 days after `from`"),
  })
  .refine((v) => v.to >= v.from && Temporal.PlainDate.from(v.from).until(v.to).days <= 62, {
    error: "`to` must be on or after `from`, at most 62 days later",
  });

export const OPERATIONS = [
  op({
    name: "get_agenda",
    title: "Get agenda",
    description:
      "Occurrences of tasks, habits and events per day in a date range (expanded from repeating series), with done state and goals. Use the returned item_id + occurrence to complete or move.",
    write: false,
    input: agendaInput,
    run: async (p, { from, to }) => {
      const raw = await call(p, "agenda_data", { from, to });
      if (!isRecord(raw)) throw new ApiError(500, "internal");
      // Shapes come from api_call's SQL (to_jsonb of these tables).
      const days = buildAgenda({
        items: raw.items as ItemRow[],
        exceptions: raw.exceptions as ItemExceptionRow[],
        entries: raw.entries as EntryRow[],
        goals: raw.goals as Pick<GoalRow, "id" | "title" | "color" | "icon">[],
        from: Temporal.PlainDate.from(from),
        to: Temporal.PlainDate.from(to),
        timeZone: p.timeZone,
      });
      return {
        time_zone: p.timeZone,
        days: days.map((d) => ({
          date: d.date,
          done: d.done,
          total: d.total,
          items: [...d.habits, ...d.agenda].map((a) => ({
            item_id: a.itemId,
            occurrence: a.occurrence,
            kind: a.kind,
            title: a.title,
            all_day: a.allDay,
            time: a.time,
            end_time: a.endTime,
            location: a.location,
            recurring: a.recurring,
            done: a.done,
            status: a.status,
            goal: a.goal ? { id: a.goal.id, title: a.goal.title, icon: a.goal.icon } : null,
          })),
        })),
      };
    },
  }),
  op({
    name: "search",
    title: "Search",
    description: "Find items (by title or notes) and goals (by title). Returns ids to use with the other tools.",
    write: false,
    input: z.object({ query: z.string().trim().min(1).max(100) }),
    run: (p, { query }) => call(p, "search", { query }),
  }),
  op({
    name: "list_goals",
    title: "List goals",
    description: "All the user's goals with their dates, icon and color.",
    write: false,
    input: z.object({}),
    run: (p) => call(p, "list_goals", {}),
  }),
  op({
    name: "create_item",
    title: "Create item",
    description:
      'Create a task, habit or event. Either pass `text` in natural language (Spanish or English, e.g. "gym lunes miércoles y viernes 7am" or "dentist friday 10am") or a structured `item`. Returns action_id for undo.',
    write: true,
    input: z
      .object({
        text: z.string().trim().min(1).max(200).optional().describe("Natural language, parsed like the app's quick add"),
        item: itemInput.optional().describe("Structured item; dtstart is local (YYYY-MM-DD or YYYY-MM-DDTHH:mm)"),
        reminders: z.array(z.int().min(0).max(40320)).max(5).optional().describe("Minutes before the start"),
      })
      .refine((v) => (v.text === undefined) !== (v.item === undefined), { error: "Pass exactly one of `text` or `item`" }),
    run: (p, input, key) => {
      let item: Record<string, unknown>;
      if (input.text !== undefined) {
        const d = parseQuickAdd(input.text, { locale: p.locale, today: todayIn(p.timeZone) });
        const dtstart = `${d.date.toString()}T${d.time ? d.time.toString().slice(0, 5) : "00:00"}:00`;
        const end = countEnd(dtstart, d.time === null, p.timeZone, d.durationMinutes, d.rrule);
        if (end === null) throw new ApiError(400, "invalid_input", "The repetitions never end");
        item = {
          kind: d.kind,
          title: d.title,
          all_day: d.time === null,
          dtstart,
          tzid: p.timeZone,
          duration_minutes: d.durationMinutes,
          rrule: d.rrule,
          ...end,
        };
      } else if (input.item) {
        const tzid = input.item.tzid ?? p.timeZone;
        const allDay = input.item.all_day ?? input.item.dtstart.length === 10;
        const dtstart = input.item.dtstart.length === 10 ? `${input.item.dtstart}T00:00:00` : input.item.dtstart;
        const end = countEnd(dtstart, allDay, tzid, input.item.duration_minutes ?? 0, input.item.rrule ?? null);
        if (end === null) throw new ApiError(400, "invalid_input", "The repetitions never end");
        item = {
          ...input.item,
          tzid,
          all_day: allDay,
          dtstart,
          ...end,
        };
      } else {
        throw new ApiError(400, "invalid_input");
      }
      return call(p, "create_item", { item, ...(input.reminders ? { reminders: input.reminders } : {}) }, key);
    },
  }),
  op({
    name: "update_item",
    title: "Update item",
    description:
      'Change an item. For a repeating series, `scope` is "all" (default), "this" (only `occurrence`) or "following" (`occurrence` and after).',
    write: true,
    input: z.object({
      id,
      patch: schemas.itemPatch,
      scope: schemas.scope.default("all"),
      occurrence: date.optional(),
    }),
    run: async (p, { id: itemId, patch, scope, occurrence }, key) => {
      const end = SCHEDULE.some((f) => patch[f] !== undefined) ? patchEnd(await readMovable(p, itemId), patch, scope, occurrence ?? null) : {};
      if (end === null) throw new ApiError(400, "invalid_input", "The repetitions never end");
      return call(p, "update_item", { id: itemId, patch: { ...patch, ...end }, scope, ...(occurrence ? { occurrence } : {}) }, key);
    },
  }),
  op({
    name: "move_item",
    title: "Move occurrence",
    description:
      "Move one occurrence to another day and/or time (like dragging it in the calendar). For repeating items choose `scope`; \"all\" shifts the whole series (and its weekdays) by the same number of days.",
    write: true,
    input: z.object({
      id,
      occurrence: date.describe("The occurrence's original date (from get_agenda)"),
      date,
      time: time.nullable().optional().describe("HH:mm; null makes it all-day; omitted keeps the time"),
      scope: schemas.scope.default("this"),
    }),
    run: async (p, input, key) => {
      const plan = movePlan(await readMovable(p, input.id), input.occurrence, input.date, input.time, input.scope);
      if (!plan.ok) throw new ApiError(400, "invalid_input", plan.error);
      return call(
        p,
        "update_item",
        { id: input.id, patch: plan.patch, scope: plan.scope, ...(plan.occurrence ? { occurrence: plan.occurrence } : {}) },
        key,
      );
    },
  }),
  op({
    name: "complete",
    title: "Complete occurrence",
    description: "Mark one occurrence of a task or habit as done (or not done with done=false, or skipped).",
    write: true,
    input: z.object({
      item_id: id,
      occurrence: date,
      status: schemas.entryStatus.default("done"),
      note: z.string().max(1000).optional(),
    }),
    run: (p, input, key) => call(p, "set_entry", input, key),
  }),
  op({
    name: "delete_item",
    title: "Delete item",
    description: 'Delete an item, or for repeating series only one occurrence ("this") or it and the following ones.',
    write: true,
    input: z.object({ id, scope: schemas.scope.default("all"), occurrence: date.optional() }),
    run: (p, input, key) => call(p, "delete_item", input, key),
  }),
  op({
    name: "create_goal",
    title: "Create goal",
    description: "Create a goal with dates. Optional icon (a lucide name from the curated list) and color; link items to it with goal_id. Progress is the completion of its items.",
    write: true,
    input: z.object({ goal: schemas.goalCreate }),
    run: (p, input, key) => call(p, "create_goal", input, key),
  }),
  op({
    name: "update_goal",
    title: "Update goal",
    description: "Change a goal's fields.",
    write: true,
    input: z.object({ id, patch: schemas.goalPatch }),
    run: (p, input, key) => call(p, "update_goal", input, key),
  }),
  op({
    name: "delete_goal",
    title: "Delete goal",
    description: "Delete a goal; with delete_items its items go too, otherwise they stay without a goal.",
    write: true,
    input: z.object({ id, delete_items: z.boolean().default(false) }),
    run: (p, input, key) => call(p, "delete_goal", input, key),
  }),
  op({
    name: "undo",
    title: "Undo",
    description:
      "Revert a previous write by its action_id (every write returns one). Fails while a later change to the same data is in place: undo that one first.",
    write: true,
    input: z.object({ action_id: z.int().positive() }),
    run: (p, input, key) => call(p, "undo", input, key),
  }),
] as const;

export type OperationName = (typeof OPERATIONS)[number]["name"];
export const operation = (name: OperationName): Operation => {
  const found = OPERATIONS.find((o) => o.name === name);
  if (!found) throw new Error(`unknown operation ${name}`);
  return found as Operation;
};

