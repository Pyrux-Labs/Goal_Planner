import "server-only";
import type { Json } from "@gp/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { PRODUCT, type Verdict } from "./providers";

/** Idempotent and monotonic in SQL (record_purchase): replays and out-of-order events are no-ops. */
export async function recordVerdict(provider: "mercadopago" | "polar", v: Verdict): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.rpc("record_purchase", {
    p_user_id: v.userId,
    p_provider: provider,
    p_provider_ref: v.ref,
    p_product: PRODUCT,
    p_status: v.status,
    ...(v.amount === null ? {} : { p_amount: v.amount }),
    ...(v.currency === null ? {} : { p_currency: v.currency }),
    p_raw: JSON.parse(JSON.stringify(v.raw)) as Json,
  });
  // An unknown user (deleted account) is not worth a provider retry.
  return !error || error.code === "P0002";
}
