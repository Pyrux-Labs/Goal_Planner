"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { createInviteLink, type InviteState } from "@/lib/social-actions";

/** Creates an invite link (friend, or to a shared item) and offers to share/copy it. */
export function InviteLink({ itemId }: { itemId?: string }) {
  const t = useTranslations("social");
  const [state, action, pending] = useActionState<InviteState, FormData>(createInviteLink, { status: "idle" });
  const [copied, setCopied] = useState(false);

  if (state.status === "created") {
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={`invite-${itemId ?? "friend"}`} className="text-sm font-medium">
          {t("inviteReady")}
        </label>
        <input
          id={`invite-${itemId ?? "friend"}`}
          readOnly
          value={state.url}
          onFocus={(e) => {
            e.currentTarget.select();
          }}
          className="h-11 rounded-control border border-line bg-raised px-3 tabular text-xs"
        />
        <button
          type="button"
          onClick={() => {
            const data = { title: "Goal Planner", text: t("inviteText"), url: state.url };
            if (typeof navigator.share === "function" && navigator.canShare(data)) {
              void navigator.share(data).catch(() => undefined);
              return;
            }
            void navigator.clipboard.writeText(state.url).then(() => {
              setCopied(true);
            });
          }}
          className="h-11 rounded-control bg-ember px-4 text-sm font-semibold text-on-accent shadow-panel transition-[filter] hover:brightness-110"
        >
          {copied ? t("copied") : t("shareLink")}
        </button>
        <p className="text-xs text-faint">{t("inviteHint")}</p>
      </div>
    );
  }
  return (
    <form action={action}>
      {itemId ? <input type="hidden" name="item_id" value={itemId} /> : null}
      <button type="submit" disabled={pending} className="h-11 w-full rounded-control bg-raised px-4 text-sm font-semibold hover:bg-overlay disabled:opacity-60">
        {itemId ? t("inviteToItem") : t("inviteFriend")}
      </button>
      {state.status === "error" ? (
        <p role="alert" className="pt-2 text-sm text-accent-text">
          {t("failed")}
        </p>
      ) : null}
    </form>
  );
}
