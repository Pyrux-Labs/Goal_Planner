"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { createClient, getUserId } from "@/lib/supabase/server";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Switches the UI language from anywhere: cookie for everyone, profile too when signed in. */
export async function setLocale(locale: string): Promise<void> {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
  const userId = await getUserId().catch(() => null); // the cookie alone already does it
  if (userId) {
    const supabase = await createClient();
    await supabase.from("profiles").update({ locale }).eq("id", userId);
  }
  revalidatePath("/", "layout");
}
