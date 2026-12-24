"use client";

import { RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { buttonClass } from "@/components/ui/button";
import { PageShell } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { reportError } from "@/lib/telemetry/browser";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("today");
  useEffect(() => {
    reportError(error, "react");
  }, [error]);
  return (
    <PageShell width="narrow">
      <Panel role="alert" className="flex flex-col items-start gap-3">
        <h1 className="font-display text-2xl font-semibold tracking-tight">{t("errorTitle")}</h1>
        <p className="text-muted">{t("errorBody")}</p>
        <button type="button" onClick={reset} className={buttonClass({ variant: "primary", className: "mt-2" })}>
          <RotateCw className="size-4" strokeWidth={2} />
          {t("retry")}
        </button>
      </Panel>
    </PageShell>
  );
}
