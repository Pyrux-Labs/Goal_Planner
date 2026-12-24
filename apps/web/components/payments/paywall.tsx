import { getFormatter, getTranslations } from "next-intl/server";
import { serverEnv } from "@/lib/env";
import { startCheckout } from "@/lib/payments/actions";
import { must } from "@/lib/supabase/must";
import { createClient } from "@/lib/supabase/server";

const priceSchema = (v: unknown) => {
  if (typeof v !== "object" || v === null || !("annual_stats" in v)) return null;
  const p = v.annual_stats;
  if (typeof p !== "object" || p === null || !("usd" in p) || !("ars" in p)) return null;
  const usd = Number(p.usd);
  const ars = Number(p.ars);
  return Number.isFinite(usd) && Number.isFinite(ars) ? { usd, ars } : null;
};

/** Locked annual stats: one-time purchase, credited only by the provider's webhook. */
export async function Paywall({ checkout }: { checkout: "done" | "failed" | null }) {
  const [t, format] = await Promise.all([getTranslations("payments"), getFormatter()]);
  const supabase = await createClient();
  const config = must(await supabase.from("app_config").select("value").eq("key", "prices").maybeSingle());
  const price = priceSchema(config?.value);
  const mp = serverEnv.mercadopago?.accessToken ? true : false;
  const polar = serverEnv.polar?.accessToken && serverEnv.polar.productId ? true : false;
  const button = "flex h-11 items-center justify-center rounded-control px-4 text-sm font-semibold";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t("pitch")}</p>
      {price ? (
        <p className="text-2xl font-bold">
          {format.number(price.usd, { style: "currency", currency: "USD", maximumFractionDigits: 0 })}{" "}
          <span className="text-sm font-normal text-muted">{t("once")}</span>
        </p>
      ) : null}
      {checkout === "done" ? (
        <p role="status" className="rounded-control bg-raised p-3 text-sm">
          {t("processing")}
        </p>
      ) : null}
      {checkout === "failed" ? (
        <p role="alert" className="rounded-control bg-raised p-3 text-sm text-accent-text">
          {t("failed")}
        </p>
      ) : null}
      {mp || polar ? (
        <form action={startCheckout} className="flex flex-col gap-2 sm:flex-row">
          {mp && price ? (
            <button type="submit" name="provider" value="mercadopago" className={`${button} grow bg-ember text-on-accent shadow-panel transition-[filter] hover:brightness-110`}>
              {t("payMercadoPago", { price: format.number(price.ars, { style: "currency", currency: "ARS", maximumFractionDigits: 0 }) })}
            </button>
          ) : null}
          {polar ? (
            <button type="submit" name="provider" value="polar" className={`${button} grow bg-raised hover:bg-overlay`}>
              {t("payCard")}
            </button>
          ) : null}
        </form>
      ) : (
        <p className="text-sm text-faint">{t("soon")}</p>
      )}
      <p className="text-xs text-faint">{t("restore")}</p>
    </div>
  );
}
