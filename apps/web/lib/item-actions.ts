"use server";

import { DomainError } from "@gp/db";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ErrorKey, FormState } from "@/lib/auth-errors";
import { createPayload, movePlan, parseItemForm, updatePlan, type Scope } from "@/lib/item-form";
import { getViewer } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export interface ActionResult {
  ok: boolean;
  error?: ErrorKey;
  actionId?: number;
}

function errorKey(code: string | undefined): ErrorKey {
  switch (code) {
    case DomainError.notFound:
      return "not_found";
    case DomainError.superseded:
      return "superseded";
    case DomainError.invalidInput:
    case DomainError.checkViolation:
      return "invalid";
    default:
      return "unknown";
  }
}

function actionIdOf(data: unknown): number | undefined {
  if (typeof data === "object" && data !== null && "action_id" in data) {
    const id = (data as { action_id: unknown }).action_id;
    return typeof id === "number" ? id : undefined;
  }
  return undefined;
}

const asScope = (v: FormDataEntryValue | null): Scope => (v === "this" || v === "following" ? v : "all");
const backTo = (date: string): Route => `/?d=${date}` as Route;

/** Creates or edits an item from the full form or the quick-add sheet. */
export async function saveItem(_prev: FormState, fd: FormData): Promise<FormState> {
  const viewer = await getViewer();
  const parsed = parseItemForm(fd);
  if (!parsed.ok) return { fields: parsed.fields };
  const v = parsed.value;
  const supabase = await createClient();
  const id = fd.get("id");

  if (typeof id !== "string" || id === "") {
    const reminders = v.time === null ? [] : v.reminder === undefined ? null : v.reminder === null ? [] : [v.reminder];
    const { error } = await supabase.rpc("create_item", {
      p_item: createPayload(v, viewer.profile.timezone),
      ...(reminders === null ? {} : { p_reminders: reminders }),
    });
    if (error) return { error: errorKey(error.code) };
  } else {
    const { data: old, error: readError } = await supabase.from("items").select("*").eq("id", id).maybeSingle();
    if (readError || !old) return { error: "not_found" };
    const occurrenceRaw = fd.get("occurrence");
    const occurrence = typeof occurrenceRaw === "string" && occurrenceRaw !== "" ? occurrenceRaw : null;
    const plan = updatePlan(v, old, asScope(fd.get("scope")), occurrence);
    if (!plan.ok) return { error: plan.error };

    const { data, error } = await supabase.rpc("update_item", {
      p_id: id,
      p_patch: plan.patch,
      p_scope: plan.scope,
      ...(plan.occurrence === null ? {} : { p_occurrence: plan.occurrence }),
    });
    if (error) return { error: errorKey(error.code) };

    // Reminders belong to the series ("this" cannot change them).
    if (plan.scope !== "this" && v.reminder !== undefined) {
      const target =
        typeof data === "object" && data !== null && "item" in data
          ? String((data as { item: { id: unknown } }).item.id)
          : id;
      await supabase.from("reminders").delete().eq("item_id", target);
      if (v.reminder !== null && v.time !== null) {
        await supabase.from("reminders").insert({ item_id: target, offset_minutes: v.reminder });
      }
    }
  }

  revalidatePath("/", "layout");
  // The quick-add sheet stays on the page and navigates itself.
  if (fd.get("stay") === "1") return { ok: true };
  redirect(backTo(v.date));
}

/** Deletes one occurrence, this and following, or the whole series. */
export async function deleteItem(_prev: FormState, fd: FormData): Promise<FormState> {
  await getViewer();
  const id = fd.get("id");
  if (typeof id !== "string") return { error: "not_found" };
  const occurrence = fd.get("occurrence");
  const back = fd.get("back");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_item", {
    p_id: id,
    p_scope: asScope(fd.get("scope")),
    ...(typeof occurrence === "string" && occurrence !== "" ? { p_occurrence: occurrence } : {}),
  });
  if (error) return { error: errorKey(error.code) };
  revalidatePath("/", "layout");
  redirect(typeof back === "string" && /^\d{4}-\d{2}-\d{2}$/.test(back) ? backTo(back) : "/");
}

/** Sets the explicit state of one occurrence (never a toggle, so retries are safe). */
export async function setEntry(itemId: string, occurrence: string, done: boolean): Promise<ActionResult> {
  await getViewer();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_entry", {
    p_item_id: itemId,
    p_occurrence: occurrence,
    p_status: done ? "done" : "undone",
  });
  if (error) return { ok: false, error: errorKey(error.code) };
  revalidatePath("/", "layout");
  const actionId = actionIdOf(data);
  return actionId === undefined ? { ok: true } : { ok: true, actionId };
}

/** Logs (or clears, with null) the value of a measurable habit. */
export async function logValue(itemId: string, occurrence: string, value: number | null): Promise<ActionResult> {
  await getViewer();
  if (value !== null && !Number.isFinite(value)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } =
    value === null
      ? await supabase.rpc("set_entry", { p_item_id: itemId, p_occurrence: occurrence, p_status: "undone" })
      : await supabase.rpc("log_value", { p_item_id: itemId, p_occurrence: occurrence, p_value: value });
  if (error) return { ok: false, error: errorKey(error.code) };
  revalidatePath("/", "layout");
  const actionId = actionIdOf(data);
  return actionId === undefined ? { ok: true } : { ok: true, actionId };
}

export interface MoveInput {
  itemId: string;
  occurrence: string;
  date: string;
  /** "HH:mm"; undefined keeps the time (month view). */
  time?: string;
  scope: Scope;
}

/** Drag and drop (or Alt+arrows) in the calendar. */
export async function moveOccurrence(input: MoveInput): Promise<ActionResult> {
  await getViewer();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || (input.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time))) {
    return { ok: false, error: "invalid" };
  }
  const supabase = await createClient();
  const { data: old } = await supabase.from("items").select("*").eq("id", input.itemId).maybeSingle();
  if (!old) return { ok: false, error: "not_found" };
  const plan = movePlan(old, input.occurrence, input.date, input.time, input.scope);
  if (!plan.ok) return { ok: false, error: plan.error };
  const { data, error } = await supabase.rpc("update_item", {
    p_id: input.itemId,
    p_patch: plan.patch,
    p_scope: plan.scope,
    ...(plan.occurrence === null ? {} : { p_occurrence: plan.occurrence }),
  });
  if (error) return { ok: false, error: errorKey(error.code) };
  revalidatePath("/", "layout");
  const actionId = actionIdOf(data);
  return actionId === undefined ? { ok: true } : { ok: true, actionId };
}
