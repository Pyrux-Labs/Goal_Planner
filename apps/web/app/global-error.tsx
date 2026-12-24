"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportError } from "@/lib/telemetry/browser";
import "./globals.css";

/**
 * Last resort when the root layout itself fails: no providers, no messages,
 * so the copy is bilingual and the styles come straight from globals.css.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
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
            <button type="button" onClick={reset} className="h-11 rounded-control bg-ember px-5 text-sm font-bold text-on-accent">
              Reintentar · Retry
            </button>
            <Link href="/" className="flex h-11 items-center rounded-control border border-line px-5 text-sm font-bold">
              Goal Planner
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
