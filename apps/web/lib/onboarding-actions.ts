"use server";

import { isGoalIcon, schemas, suggestIcon, todayIn } from "@gp/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth-errors";
import { createPayload } from "@/lib/item-form";
import { goalYear } from "@/lib/onboarding";
import { getViewer } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

/** Step 3: the goal for the year, from today to December 31st (of next year once December starts). */
export async function createFirstGoal(_prev: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await getViewer();
  const today = todayIn(profile.timezone);
  const title = text(fd, "title");
  const icon = text(fd, "icon");
  const parsed = schemas.goalCreate.safeParse({
    title,
    color: text(fd, "color") || "accent",
    icon: isGoalIcon(icon) ? icon : suggestIcon(title),
    start_date: today.toString(),
    end_date: today.with({ year: goalYear(today), month: 12, day: 31 }).toString(),
  });
  if (!parsed.success) return { fields: { title: "required" } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_goal", { p_goal: parsed.data });
  if (error) {
    console.error("onboarding: create_goal failed", error.code, error.message);
    return { error: "unknown" };
  }
  const goal = typeof data === "object" && data !== null && "goal" in data ? (data as { goal: { id: string } }).goal : null;
  redirect(goal ? `/onboarding/habits?goal=${goal.id}` : "/onboarding/habits");
}

/** Step 4: up to three daily habits, linked to the goal when there is one. */
export async function createFirstHabits(_prev: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await getViewer();
  const today = todayIn(profile.timezone).toString();
  const goalId = text(fd, "goal_id");
  const titles = fd
    .getAll("habit")
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter((v) => v.length > 0 && v.length <= 200)
    .slice(0, 3);
  const supabase = await createClient();
  for (const title of titles) {
    const { error } = await supabase.rpc("create_item", {
      p_item: createPayload(
        {
          kind: "habit",
          title,
          date: today,
          time: null,
          durationMinutes: 0,
          location: null,
          notes: null,
          goalId: /^[0-9a-f-]{36}$/i.test(goalId) ? goalId : null,
          repeat: { kind: "daily", interval: 1, count: null },
          visibility: profile.default_visibility === "friends" || profile.default_visibility === "members" ? profile.default_visibility : "private",
          reminder: null,
        },
        profile.timezone,
      ),
    });
    if (error) {
      console.error("onboarding: create_item failed", error.code, error.message);
      return { error: "unknown" };
    }
  }
  redirect("/onboarding/done");
}

/** Step 5: onboarding is over; the app opens on Today. */
export async function finishOnboarding(): Promise<void> {
  const { id } = await getViewer();
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", id);
  // Ignoring this sends the (app) layout back to onboarding in a loop: fail loudly instead.
  if (error) {
    console.error("onboarding: saving onboarded_at failed", error.code, error.message);
    throw new Error("onboarding_not_saved");
  }
  revalidatePath("/", "layout");
  redirect("/");
}
