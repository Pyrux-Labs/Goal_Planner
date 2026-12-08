import { getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";
import { GoogleButton } from "./google-button";

function AppleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5" aria-hidden="true" fill="currentColor">
      <path d="M16.37 12.62c-.02-2.13 1.74-3.15 1.82-3.2-.99-1.45-2.54-1.65-3.09-1.67-1.31-.13-2.57.78-3.23.78-.67 0-1.7-.76-2.79-.74-1.43.02-2.76.84-3.5 2.12-1.5 2.6-.38 6.44 1.07 8.55.71 1.03 1.55 2.19 2.65 2.15 1.07-.04 1.47-.69 2.76-.69 1.28 0 1.65.69 2.78.67 1.15-.02 1.87-1.05 2.57-2.09.81-1.19 1.14-2.35 1.16-2.41-.03-.01-2.22-.85-2.24-3.37ZM14.26 6.36c.58-.71.98-1.69.87-2.67-.84.03-1.86.56-2.46 1.27-.54.62-1.01 1.62-.89 2.58.94.07 1.9-.48 2.48-1.18Z" />
    </svg>
  );
}

/** "Or" + Google (Identity Services, on our page) + Apple, shown but disabled until it exists. */
export async function OAuthButtons({ next }: { next: string }) {
  const [t, locale, nonce] = await Promise.all([
    getTranslations("auth"),
    getLocale(),
    headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);

  return (
    <div className="mt-6 flex flex-col gap-3">
      <div className="flex items-center gap-3 text-xs font-semibold text-faint" role="separator">
        <span className="h-px grow bg-line" />
        {t("or")}
        <span className="h-px grow bg-line" />
      </div>
      {serverEnv.googleClientId ? (
        <GoogleButton
          clientId={serverEnv.googleClientId}
          next={next}
          locale={locale}
          supabaseUrl={serverEnv.supabaseUrl}
          supabaseKey={serverEnv.supabaseKey}
          nonce={nonce}
        />
      ) : null}
      <button
        type="button"
        disabled
        aria-describedby="apple-soon"
        className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-control border border-line bg-raised/60 text-sm font-semibold text-faint"
      >
        <AppleLogo />
        {t("apple")}
        <span id="apple-soon" className="rounded-full bg-overlay px-2 py-0.5 text-xs font-bold text-muted">
          {t("comingSoon")}
        </span>
      </button>
    </div>
  );
}
