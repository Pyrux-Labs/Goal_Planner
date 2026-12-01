"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { mercadoPagoCheckout, polarCheckout } from "./providers";

async function origin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "www.goalplanner.com.ar"}`;
}

/** Sends the user to the provider's checkout. Nothing is credited here: only the webhook does. */
export async function startCheckout(fd: FormData) {
  const { id, email } = await getViewer();
  const provider = fd.get("provider");
  const supabase = await createClient();
  const { data: prices } = await supabase.from("app_config").select("value").eq("key", "prices").maybeSingle();
  const value: unknown = prices?.value;
  const ars =
    typeof value === "object" && value !== null && "annual_stats" in value && typeof value.annual_stats === "object" && value.annual_stats !== null && "ars" in value.annual_stats
      ? Number(value.annual_stats.ars)
      : NaN;
  const url =
    provider === "mercadopago" && Number.isFinite(ars) && ars > 0
      ? await mercadoPagoCheckout(id, ars, await origin())
      : provider === "polar"
        ? await polarCheckout(id, email || null, await origin())
        : null;
  redirect(url ?? "/stats?checkout=failed");
}
