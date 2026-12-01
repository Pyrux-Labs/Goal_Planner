import type { Metadata, Route } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { CreateTokenForm } from "@/components/connections/create-token-form";
import { revokeToken, undoConnectionAction, updateConnection } from "@/lib/connection-actions";
import { getViewer } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("connections");
  return { title: t("title") };
}

const small = "h-9 rounded-lg px-3 text-sm font-semibold";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-2xl bg-surface p-5">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

async function History({ actorId }: { actorId: string }) {
  const t = await getTranslations("connections");
  const format = await getFormatter();
  const supabase = await createClient();
  const { data } = await supabase.rpc("connection_history", { p_actor_id: actorId, p_limit: 20 });
  if (!data || data.length === 0) return <p className="text-sm text-muted">{t("noHistory")}</p>;
  return (
    <ul className="flex flex-col divide-y divide-line">
      {data.map((h) => (
        <li key={h.action_id} className="flex items-center gap-3 py-2 text-sm">
          <span className="min-w-0 grow">
            <span className="block truncate font-medium">{h.title ?? h.action}</span>
            <span className="text-xs text-faint">
              {`${h.action} · ${format.dateTime(new Date(h.created_at), { dateStyle: "medium", timeStyle: "short" })}`}
            </span>
          </span>
          {h.reverted ? (
            <span className="text-xs text-muted">{t("undone")}</span>
          ) : (
            <form action={undoConnectionAction}>
              <input type="hidden" name="action_id" value={h.action_id} />
              <button type="submit" aria-label={t("undoLabel", { title: h.title ?? h.action })} className={`${small} bg-raised hover:bg-overlay`}>
                {t("undo")}
              </button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}

export default async function ConnectionsPage() {
  await getViewer();
  const [t, format] = await Promise.all([getTranslations("connections"), getFormatter()]);
  const supabase = await createClient();
  const [{ data: tokens }, { data: clients }] = await Promise.all([
    supabase.from("personal_tokens").select("id, name, prefix, scopes, last_used_at, revoked_at, created_at").order("created_at", { ascending: false }),
    supabase.from("ai_connections").select("client_id, client_name, access, last_used_at, revoked_at, created_at").order("created_at", { ascending: false }),
  ]);
  const when = (iso: string | null) => (iso ? format.relativeTime(new Date(iso)) : t("never"));
  const activeTokens = (tokens ?? []).filter((x) => !x.revoked_at);

  return (
    <main id="main" className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6 pb-28">
      <div className="flex flex-col gap-1">
        <Link href={"/settings" as Route} className="text-sm text-muted hover:text-text">
          {t("back")}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted">
          {t("intro")}{" "}
          <Link href={"/docs/connect" as Route} className="font-semibold text-accent-text underline-offset-2 hover:underline">
            {t("howTo")}
          </Link>
        </p>
      </div>

      <Section id="ai-clients" title={t("aiTitle")}>
        {(clients ?? []).length === 0 ? <p className="text-sm text-muted">{t("noClients")}</p> : null}
        <ul className="flex flex-col gap-4">
          {(clients ?? []).map((c) => (
            <li key={c.client_id} className="flex flex-col gap-3 rounded-xl border border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{c.client_name ?? c.client_id}</p>
                  <p className="text-xs text-faint">
                    {c.revoked_at ? t("revoked") : `${c.access === "read_write" ? t("readWrite") : t("read")} · ${t("lastUsed", { when: when(c.last_used_at) })}`}
                  </p>
                </div>
                <form action={updateConnection} className="flex gap-2">
                  <input type="hidden" name="client_id" value={c.client_id} />
                  {c.revoked_at ? (
                    <button type="submit" name="intent" value="restore" className={`${small} bg-raised hover:bg-overlay`}>
                      {t("restore")}
                    </button>
                  ) : (
                    <>
                      <input type="hidden" name="access" value={c.access === "read_write" ? "read" : "read_write"} />
                      <button type="submit" name="intent" value="access" className={`${small} bg-raised hover:bg-overlay`}>
                        {c.access === "read_write" ? t("makeReadOnly") : t("allowWrites")}
                      </button>
                      <button type="submit" name="intent" value="revoke" className={`${small} border border-line hover:bg-raised`}>
                        {t("revoke")}
                      </button>
                    </>
                  )}
                </form>
              </div>
              <details className="group">
                <summary className="cursor-pointer text-sm font-medium text-muted hover:text-text">{t("history")}</summary>
                <div className="pt-2">
                  <History actorId={c.client_id} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="tokens" title={t("tokensTitle")}>
        <p className="text-sm text-muted">{t("tokensIntro")}</p>
        <CreateTokenForm />
        <ul className="flex flex-col gap-4">
          {activeTokens.map((x) => (
            <li key={x.id} className="flex flex-col gap-3 rounded-xl border border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{x.name}</p>
                  <p className="text-xs text-faint">
                    <span className="font-mono">{`${x.prefix}…`}</span>
                    {` · ${x.scopes.includes("read_write") ? t("readWrite") : t("read")} · ${t("lastUsed", { when: when(x.last_used_at) })}`}
                  </p>
                </div>
                <form action={revokeToken}>
                  <input type="hidden" name="id" value={x.id} />
                  <button type="submit" aria-label={t("revokeLabel", { name: x.name })} className={`${small} border border-line hover:bg-raised`}>
                    {t("revoke")}
                  </button>
                </form>
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-muted hover:text-text">{t("history")}</summary>
                <div className="pt-2">
                  <History actorId={x.id} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Section>
    </main>
  );
}
