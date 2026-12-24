import { isOurs } from "@/lib/telemetry/event";
import { reportError } from "@/lib/telemetry/browser";

// Only two listeners: the Sentry SDK (~150 KB gzipped) is downloaded when something actually fails.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  window.addEventListener("error", (event) => {
    if (isOurs(event.error)) reportError(event.error, "onerror");
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (isOurs(event.reason)) reportError(event.reason, "onunhandledrejection");
  });
}
