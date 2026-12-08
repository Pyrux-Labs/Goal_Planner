"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { createToken, type TokenState } from "@/lib/connection-actions";

const field = "h-11 rounded-control border border-line bg-raised px-3 text-sm";

/** New personal token; the value is shown once, right here. */
export function CreateTokenForm() {
  const t = useTranslations("connections");
  const [state, action, pending] = useActionState<TokenState, FormData>(createToken, { status: "idle" });
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex grow flex-col gap-1.5">
          <label htmlFor="token-name" className="text-sm font-medium">
            {t("tokenName")}
          </label>
          <input id="token-name" name="name" required maxLength={60} placeholder={t("tokenNamePlaceholder")} className={field} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="token-scope" className="text-sm font-medium">
            {t("access")}
          </label>
          <select id="token-scope" name="scope" defaultValue="read" className={field}>
            <option value="read">{t("read")}</option>
            <option value="read_write">{t("readWrite")}</option>
          </select>
        </div>
        <button type="submit" disabled={pending} className="h-11 rounded-control bg-ember px-4 text-sm font-semibold text-on-accent shadow-panel transition-[filter] hover:brightness-110 disabled:opacity-60">
          {t("createToken")}
        </button>
      </form>
      {state.status === "created" ? (
        <div className="flex flex-col gap-2 rounded-control bg-raised p-3">
          <label htmlFor="new-token" className="text-sm font-medium">
            {t("tokenCreated", { name: state.name })}
          </label>
          <input
            id="new-token"
            readOnly
            value={state.token}
            onFocus={(e) => {
              e.currentTarget.select();
            }}
            className="h-11 rounded-lg border border-line bg-bg px-3 tabular text-xs"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(state.token).then(() => {
                  setCopied(true);
                });
              }}
              className="h-9 rounded-lg bg-overlay px-3 text-sm font-semibold"
            >
              {copied ? t("copied") : t("copy")}
            </button>
            <p className="text-xs text-faint">{t("tokenOnce")}</p>
          </div>
        </div>
      ) : null}
      <p role="status" className="text-sm text-accent-text empty:hidden">
        {state.status === "error" ? t(state.error === "too_many" ? "tooMany" : "failed") : ""}
      </p>
    </div>
  );
}
