import { getTranslations } from "next-intl/server";
import { SiteFooter } from "@/components/site-footer";
import { LogoMark } from "@/components/ui/logo";
import { StarField } from "@/components/ui/star-field";

const WEEK = ["L", "M", "M", "J", "V", "S", "D"] as const;
const DONE = [true, true, false, true, true, true, false] as const;

export async function ComingSoon() {
  const t = await getTranslations("soon");

  return (
    <div className="relative flex min-h-dvh flex-col">
      <StarField intensity="full" />
      <main id="main" className="relative z-1 mx-auto flex w-full max-w-2xl grow flex-col justify-center px-6 py-16">
        <div className="flex items-center gap-3">
          <LogoMark className="size-10" />
          <p className="font-display text-lg font-semibold">{t("title")}</p>
        </div>
        <h1 className="mt-8 font-display text-hero font-semibold tracking-tight text-balance sm:text-mega">{t("headline")}</h1>
        <p className="mt-6 max-w-xl text-lg text-muted">{t("body")}</p>

        <div aria-hidden="true" className="mt-12 flex w-fit gap-2 rounded-panel border border-line bg-panel/80 p-3">
          {WEEK.map((day, i) => (
            <div key={i} className="flex w-8 flex-col items-center gap-2">
              <span className="text-xs text-faint">{day}</span>
              <span className={DONE[i] ? "size-6 rounded-md bg-ember" : "size-6 rounded-md border border-ghost"} />
            </div>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
