"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/telemetry/browser";
import "./globals.css";

/**
 * Last resort when the root layout itself fails: no providers, no messages,
 * so the copy is bilingual and the styles come straight from globals.css.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportError(error, "react");
  }, [error]);
  return (
    <html lang="es" data-theme="dark">
      <body className="min-h-dvh bg-bg font-sans text-text antialiased">
        <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6">
          <h1 className="text-3xl font-bold tracking-tight">Algo falló · Something went wrong</h1>
          <p className="text-muted">Tus datos están a salvo. Probá de nuevo. · Your data is safe. Try again.</p>
          <div className="flex gap-3">
            <button type="button" onClick={retry} className="h-11 rounded-control bg-ember px-5 text-sm font-bold text-on-accent">
              Reintentar · Retry
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load: from "/", a <Link> to "/" stays on this screen */}
            <a href="/" className="flex h-11 items-center rounded-control border border-line px-5 text-sm font-bold">
              Goal Planner
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
