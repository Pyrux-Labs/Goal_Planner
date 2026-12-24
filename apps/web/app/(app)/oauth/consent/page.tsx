import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { decideConsent } from "@/lib/connection-actions";
import { getViewer } from "@/lib/profile";
import { isVerdict } from "@/lib/supabase/refresh-guard";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("connections");
  return { title: t("consentTitle") };
}

/** OAuth 2.1 consent (Supabase OAuth server): the user picks read or read/write. */
export default async function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  const { email } = await getViewer();
  const t = await getTranslations("connections");
  const id = (await searchParams).authorization_id;
  const authorizationId = typeof id === "string" ? id : "";
  const supabase = await createClient();
  const { data, error } = authorizationId ? await supabase.auth.oauth.getAuthorizationDetails(authorizationId) : { data: null, error: null };
  // Only the login service can say the request isn't valid; not answering is not that.
  if (error && !isVerdict(error.status ?? 0, error.code)) throw error;

  if (data && "redirect_url" in data) redirect(data.redirect_url);
  if (!data) {
    return (
      <main id="main" className="mx-auto flex max-w-md flex-col gap-3 px-4 py-10">
        <h1 className="text-2xl font-bold">{t("consentTitle")}</h1>
        <p className="text-sm text-muted">{t("consentInvalid")}</p>
      </main>
    );
  }

  const client = data.client;
  let host = "";
  try {
    host = new URL(data.redirect_uri).host;
  } catch {
    host = data.redirect_uri;
  }

  return (
    <main id="main" className="mx-auto flex max-w-md flex-col gap-5 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">{t("consentHeading", { client: client.name || client.id })}</h1>
      <p className="text-sm text-muted">{t("consentBody", { email, host })}</p>
      <form action={decideConsent} className="flex flex-col gap-4">
        <input type="hidden" name="authorization_id" value={data.authorization_id} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">{t("access")}</legend>
          {(["read", "read_write"] as const).map((access) => (
            <label key={access} className="flex cursor-pointer gap-3 rounded-control border border-line bg-raised p-3 has-checked:border-accent">
              <input type="radio" name="access" value={access} defaultChecked={access === "read"} className="mt-1 accent-accent" />
              <span>
                <span className="block text-sm font-semibold">{access === "read" ? t("read") : t("readWrite")}</span>
                <span className="block text-xs text-muted">{access === "read" ? t("readHint") : t("readWriteHint")}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex gap-2">
          <button type="submit" name="decision" value="deny" className="h-11 flex-1 rounded-control border border-line text-sm font-semibold hover:bg-raised">
            {t("deny")}
          </button>
          <button type="submit" name="decision" value="approve" className="h-11 flex-1 rounded-control bg-ember text-sm font-semibold text-on-accent shadow-panel transition-[filter] hover:brightness-110">
            {t("approve")}
          </button>
        </div>
      </form>
    </main>
  );
}
