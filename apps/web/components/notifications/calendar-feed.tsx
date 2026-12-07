"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { revokeCalendarFeed, rotateCalendarFeed } from "@/lib/push-actions";

const button = "flex h-11 items-center justify-center rounded-control px-4 text-sm font-semibold disabled:opacity-60";

/** The feed URL is shown once (only its hash is stored); making a new one revokes the old. */
export function CalendarFeed({ active }: { active: boolean }) {
  const t = useTranslations("notifications");
  const [url, setUrl] = useState<string | null>(null);
  const [hasFeed, setHasFeed] = useState(active);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const google = url ? `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(url.replace(/^https?:/, "webcal:"))}` : null;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t("feedBody")}</p>
      {url ? (
        <>
          <label htmlFor="feed-url" className="text-sm font-medium">
            {t("feedUrl")}
          </label>
          <input
            id="feed-url"
            readOnly
            value={url}
            onFocus={(e) => {
              e.currentTarget.select();
            }}
            className="h-11 rounded-control border border-line bg-raised px-3 tabular text-xs"
          />
          <p className="text-xs text-faint">{t("feedOnce")}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(url).then(() => {
                  setCopied(true);
                });
              }}
              className={`${button} flex-1 bg-raised hover:bg-overlay`}
            >
              {copied ? t("copied") : t("copy")}
            </button>
            {google ? (
              <a href={google} target="_blank" rel="noopener noreferrer" className={`${button} flex-1 border border-line hover:bg-raised`}>
                {t("addToGoogle")}
              </a>
            ) : null}
          </div>
        </>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            startTransition(async () => {
              const result = await rotateCalendarFeed();
              if (result.ok) {
                setUrl(result.url);
                setHasFeed(true);
                setCopied(false);
              }
            });
          }}
          className={`${button} flex-1 bg-ember text-on-accent shadow-panel transition-[filter] hover:brightness-110`}
        >
          {hasFeed ? t("feedRotate") : t("feedCreate")}
        </button>
        {hasFeed ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await revokeCalendarFeed();
                if (result.ok) {
                  setUrl(null);
                  setHasFeed(false);
                }
              });
            }}
            className={`${button} flex-1 border border-line hover:bg-raised`}
          >
            {t("feedRevoke")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
