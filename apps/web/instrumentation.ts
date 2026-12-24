import type { Instrumentation } from "next";

/** Pages, routes and actions that throw. `routePath` is the pattern ("/items/[id]"), never the address with its ids. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // Next also builds this file for the edge, where the SDK has no Node client. Nothing of ours runs there.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { reportServerError } = await import("@/lib/telemetry/server");
    reportServerError(error, { place: context.routePath, kind: context.routeType, method: request.method });
  }
};
