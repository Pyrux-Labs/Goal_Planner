import { BrowserClient, Scope, dedupeIntegration, defaultStackParser, linkedErrorsIntegration, makeFetchTransport } from "@sentry/nextjs";
import type { Source } from "./browser";
import { NO_DATA, screenOf, scrubEvent } from "./event";

// Only through `import()` from ./browser.
const client = new BrowserClient({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tunnel: "/api/errors",
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development",
  release: process.env._sentryRelease,
  transport: makeFetchTransport,
  transportOptions: { fetchOptions: { credentials: "omit", referrerPolicy: "no-referrer" } },
  stackParser: defaultStackParser,
  integrations: [dedupeIntegration(), linkedErrorsIntegration()],
  dataCollection: NO_DATA,
  sendClientReports: false,
  beforeSend: scrubEvent,
});
client.init();

export function capture(error: Error, source: Source): void {
  const scope = new Scope();
  scope.setClient(client);
  scope.setTransactionName(screenOf(window.location.pathname));
  scope.captureException(error, { mechanism: { type: source, handled: source === "react" } });
}
