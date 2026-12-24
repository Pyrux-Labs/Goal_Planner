import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const DSN = "https://key@o1.ingest.us.sentry.io/1";
const envelope = (dsn: string, size = 0) => [JSON.stringify({ dsn }), JSON.stringify({ type: "event" }), JSON.stringify({ message: "x".repeat(size) })].join("\n");
const post = (body: string) =>
  POST(
    new Request("https://www.goalplanner.test/api/errors", {
      method: "POST",
      body,
      headers: { cookie: "sb-auth=secret", "x-forwarded-for": "203.0.113.7", "x-vercel-forwarded-for": "203.0.113.7", referer: "https://www.goalplanner.test/u/ana", "user-agent": "Firefox" },
    }),
  );

const sent = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>();
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
  vi.stubGlobal("fetch", sent.mockReset().mockResolvedValue(new Response("{}")));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("passes the report on without saying who sent it", async () => {
  expect((await post(envelope(DSN))).status).toBe(200);
  const [input, init] = sent.mock.calls[0] ?? [];
  const request = new Request(input ?? "", { ...init, ...(init?.body ? { duplex: "half" } : {}) });
  expect(new URL(request.url).host).toBe("o1.ingest.us.sentry.io");
  expect(request.headers.get("user-agent")).toBe("Firefox");
  expect(JSON.stringify([...request.headers])).not.toMatch(/secret|203\.0\.113\.7|ana/);
});

it("is not an open relay", async () => {
  expect((await post(envelope("https://other@o2.ingest.us.sentry.io/2"))).status).toBe(403);
  expect((await post(envelope(DSN, 300 * 1024))).status).toBe(413);
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
  expect((await post(envelope(DSN))).status).toBe(404);
  expect(sent).not.toHaveBeenCalled();
});
