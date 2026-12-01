"use server";

import { schemas } from "@gp/core";
import { DomainError, type Json } from "@gp/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth-errors";
import { getViewer } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

/** Creates or edits a goal; a measurable one links a value habit and a target. */
export async function saveGoal(_prev: FormState, fd: FormData): Promise<FormState> {
  await getViewer();
  const metric = text(fd, "metric_item_id");
  const target = text(fd, "target_value").replace(",", ".");
  const raw = {
    title: text(fd, "title"),
    description: text(fd, "description") || null,
    color: text(fd, "color") || null,
    start_date: text(fd, "start_date"),
    end_date: text(fd, "end_date"),
    metric_item_id: metric || null,
    target_value: metric && target ? Number(target) : null,
    direction: metric ? (text(fd, "direction") === "increase" ? "increase" : "decrease") : null,
  };
  const parsed = schemas.goalCreate.safeParse(raw);
  if (!parsed.success) {
    const fields: FormState["fields"] = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] = issue.path[0] === "title" ? "required" : "invalid";
    return { fields };
  }
  if (raw.metric_item_id && (raw.target_value === null || !Number.isFinite(raw.target_value))) {
    return { fields: { target_value: "invalid" } };
  }

  const payload: Record<string, Json> = {};
  for (const [key, value] of Object.entries(parsed.data)) if (value !== undefined) payload[key] = value;
  const supabase = await createClient();
  const id = text(fd, "id");
  const { error } = id
    ? await supabase.rpc("update_goal", { p_id: id, p_patch: payload })
    : await supabase.rpc("create_goal", { p_goal: payload });
  if (error) return { error: error.code === DomainError.notFound ? "not_found" : "invalid" };

  revalidatePath("/", "layout");
  redirect("/goals");
}

/** Deletes a goal; its items stay (unlinked) unless asked to delete them too. */
export async function deleteGoal(_prev: FormState, fd: FormData): Promise<FormState> {
  await getViewer();
  const id = text(fd, "id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_goal", { p_id: id, p_delete_items: fd.get("delete_items") === "on" });
  if (error) return { error: error.code === DomainError.notFound ? "not_found" : "unknown" };
  revalidatePath("/", "layout");
  redirect("/goals");
}
