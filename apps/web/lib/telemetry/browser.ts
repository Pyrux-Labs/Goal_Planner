import { worthReporting } from "./event";

/** How the browser found out about the error (Sentry's own names). */
export type Source = "onerror" | "onunhandledrejection" | "react";

const MAX_PER_PAGE = 20;
let sent = 0;

/** Reports a browser error. The SDK is downloaded here, once something has already failed: a normal visit never pays for it. */
export function reportError(error: Error, source: Source): void {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || sent >= MAX_PER_PAGE || !worthReporting(error)) return;
  sent += 1;
  import("./browser-client")
    .then(({ capture }) => capture(error, source))
    .catch(() => {
      // No connection: there is no way to report it.
    });
}
