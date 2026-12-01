import { getTranslations } from "next-intl/server";
import { signInWithProvider } from "@/app/(auth)/actions";
import { serverEnv } from "@/lib/env";

/** Google / Apple buttons, rendered only when the provider is enabled by env flag. */
export async function OAuthButtons({ next }: { next: string }) {
  const providers = [
    ...(serverEnv.authGoogle ? (["google"] as const) : []),
    ...(serverEnv.authApple ? (["apple"] as const) : []),
  ];
  if (providers.length === 0) return null;
  const t = await getTranslations("auth");

  return (
    <div className="mt-6 flex flex-col gap-3">
      <p className="text-center text-xs text-faint">{t("or")}</p>
      {providers.map((provider) => (
        <form key={provider} action={signInWithProvider}>
          <input type="hidden" name="provider" value={provider} />
          <input type="hidden" name="next" value={next} />
          <button type="submit" className="h-11 w-full rounded-xl border border-line text-sm font-semibold hover:bg-raised">
            {t(provider)}
          </button>
        </form>
      ))}
    </div>
  );
}
