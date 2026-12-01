import * as Sentry from "@sentry/nextjs";
import { serverEnv } from "@/lib/env";

export function register() {
  const dsn = serverEnv.sentryDsn;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? "development",
    tracesSampleRate: 0.1,
  });
}

export const onRequestError = Sentry.captureRequestError;
