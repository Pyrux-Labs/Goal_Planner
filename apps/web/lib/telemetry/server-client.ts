import { NodeClient, Scope, defaultStackParser, linkedErrorsIntegration, makeNodeTransport } from "@sentry/nextjs";
import { serverEnv } from "@/lib/env";
import { NO_DATA, scrub, scrubEvent } from "./event";
import type { Where } from "./server";

// Only through `import()` from ./server. A bare client: no OpenTelemetry, no patched modules, no traces.
const client = new NodeClient({
  dsn: serverEnv.sentryDsn,
  environment: process.env.VERCEL_ENV ?? "development",
  release: process.env._sentryRelease,
  transport: makeNodeTransport,
  stackParser: defaultStackParser,
  integrations: [linkedErrorsIntegration()],
  dataCollection: NO_DATA,
  includeServerName: false,
  enableRuntimeChannelInjection: false,
  sendClientReports: false,
  beforeSend: scrubEvent,
});
client.init();

export async function capture(error: Error, { place, kind, method }: Where): Promise<void> {
  // These are built by us from an answer: they all share one stack, so Sentry must group them by what they say.
  const fromAnswer = kind === "database" || kind === "payments";
  const scope = new Scope();
  scope.setClient(client);
  scope.setTransactionName(place);
  scope.setTags({ kind, ...(method ? { method } : {}) });
  if (fromAnswer) scope.setFingerprint([place, scrub(error.message)]);
  scope.captureException(error, { mechanism: { type: kind, handled: fromAnswer } });
  await client.flush(2000);
}
