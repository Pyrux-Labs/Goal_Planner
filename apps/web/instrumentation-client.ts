// The Sentry browser SDK is ~130 KiB gzipped. Loading it statically put it in the
// shared chunk of every page (even with no DSN configured), so it is imported lazily
// and only when a DSN exists. Router transitions before it loads are not traced.
import type * as SentryNext from "@sentry/nextjs";

type SentryModule = typeof SentryNext;

let sentry: SentryModule | undefined;

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  void import("@sentry/nextjs").then((mod) => {
    mod.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development",
      tracesSampleRate: 0.1,
    });
    sentry = mod;
  });
}

export function onRouterTransitionStart(...args: Parameters<SentryModule["captureRouterTransitionStart"]>): void {
  sentry?.captureRouterTransitionStart(...args);
}
