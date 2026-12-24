import { serverEnv } from "@/lib/env";
import { createThrottle, scrub, toError } from "./event";

export interface Where {
  /** Route pattern ("/items/[id]") or operation ("rpc/set_entry"), never the address that was visited. */
  place: string;
  kind: "render" | "route" | "action" | "proxy" | "database" | "api" | "payments";
  method?: string;
}

// The reminders job runs every minute: without this a broken database would use up the month's quota in a day.
const isRepeat = createThrottle(5 * 60_000);

/** Lets the function finish `work` after the response is out (no-op outside Vercel). */
function keepAlive(work: Promise<unknown>): void {
  const holder = globalThis as { [key: symbol]: { get?: () => { waitUntil?: (work: Promise<unknown>) => void } | undefined } | undefined };
  holder[Symbol.for("@vercel/request-context")]?.get?.()?.waitUntil?.(work);
}

/** Reports a server error without making the answer wait. The SDK (~100 ms) loads on the first one, not on every cold start. */
export function reportServerError(thrown: unknown, where: Where): void {
  if (!serverEnv.sentryDsn) return;
  const error = toError(thrown);
  if (isRepeat([where.place, error.name, scrub(error.message)].join("|"))) return;
  keepAlive(
    import("./server-client")
      .then(({ capture }) => capture(error, where))
      .catch((failure: unknown) => console.error("error report not sent", failure)),
  );
}
