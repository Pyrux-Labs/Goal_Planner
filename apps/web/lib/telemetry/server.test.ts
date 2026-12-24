import { afterEach, beforeEach, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ sentryDsn: "https://key@o1.ingest.us.sentry.io/1" as string | undefined }));
const capture = vi.hoisted(() => vi.fn<(error: Error, where: unknown) => Promise<void>>());
vi.mock("@/lib/env", () => ({ serverEnv: env }));
vi.mock("./server-client", () => ({ capture }));

const CONTEXT = Symbol.for("@vercel/request-context");
const where = { place: "rpc/set_entry", kind: "database" } as const;

beforeEach(() => {
  vi.resetModules();
  capture.mockReset().mockResolvedValue();
  env.sentryDsn = "https://key@o1.ingest.us.sentry.io/1";
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, CONTEXT);
});

it("reports once a failure that keeps repeating", async () => {
  const { reportServerError } = await import("./server");
  reportServerError(new Error("connection refused"), where);
  reportServerError(new Error("connection refused"), where);
  reportServerError(new Error("connection refused"), { ...where, place: "rpc/undo" });
  await vi.waitFor(() => expect(capture).toHaveBeenCalledTimes(2));
});

it("keeps the function alive until the report is sent, without making the caller wait", async () => {
  const pending: Promise<unknown>[] = [];
  Reflect.set(globalThis, CONTEXT, { get: () => ({ waitUntil: (work: Promise<unknown>) => pending.push(work) }) });
  const { reportServerError } = await import("./server");
  reportServerError(new Error("boom"), where);
  expect(pending).toHaveLength(1);
  expect(capture).not.toHaveBeenCalled();
  await pending[0];
  expect(capture).toHaveBeenCalledTimes(1);
});

it("never breaks the request when the report fails", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  capture.mockRejectedValue(new Error("offline"));
  const { reportServerError } = await import("./server");
  reportServerError(new Error("boom"), where);
  await vi.waitFor(() => expect(log).toHaveBeenCalledWith("error report not sent", expect.any(Error)));
  log.mockRestore();
});

it("does nothing without a project to report to", async () => {
  env.sentryDsn = undefined;
  const { reportServerError } = await import("./server");
  reportServerError(new Error("boom"), where);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(capture).not.toHaveBeenCalled();
});
