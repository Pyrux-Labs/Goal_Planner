import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshSession } from "./proxy";

// The real supabase-js: what matters is when IT decides to delete the session's cookie.
vi.mock("@/lib/telemetry/server", () => ({ reportServerError: vi.fn() }));

const COOKIE = "sb-x-auth-token";
const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const nowInSeconds = () => Math.floor(Date.now() / 1000);
/** HS256: supabase-js asks the server about it, so no signing keys are needed here. */
const token = (exp: number) => `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({ sub: "ana", exp })}.c2ln`;

type Answer = { status: number; body?: unknown } | "never";
/** The real service sends this; without it supabase-js ignores `code`. */
const VERSION = { "x-supabase-api-version": "2024-01-01" };
const requests = vi.fn<(path: string) => void>();

function loginServiceAnswers(answer: Answer) {
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    requests(new URL(input instanceof Request ? input.url : input).pathname);
    if (answer === "never") return new Promise(() => undefined);
    const body = answer.body === undefined ? null : JSON.stringify(answer.body);
    return Promise.resolve(new Response(body, { status: answer.status, headers: VERSION }));
  });
}

/** One visit with the session's cookie, waiting as long as a visitor would. */
async function visit(session: { expiresIn: number; accessToken?: string } | null) {
  const headers = new Headers();
  if (session) {
    const expiresAt = nowInSeconds() + session.expiresIn;
    const value = {
      access_token: session.accessToken ?? token(expiresAt),
      refresh_token: "refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: expiresAt,
      user: { id: "ana" },
    };
    headers.set("cookie", `${COOKIE}=base64-${base64url(value)}`);
  }
  const result = refreshSession(new NextRequest("https://app.test/", { headers }), "https://x.supabase.co", "key");
  await vi.advanceTimersByTimeAsync(4000);
  return result;
}

beforeEach(() => {
  vi.useFakeTimers();
  requests.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const LIVE = { expiresIn: 3000 };
const EXPIRED = { expiresIn: -10 };

describe("an expired token that can't be refreshed", () => {
  it.each<[string, Answer]>([
    ["the login service is down", { status: 503 }],
    ["too many requests", { status: 429, body: { code: "over_request_rate_limit", message: "Request rate limit reached" } }],
    ["our key is refused", { status: 401, body: { message: "Invalid API key" } }],
    ["no answer at all", "never"],
  ])("keeps the session: %s", async (_, answer) => {
    loginServiceAnswers(answer);
    const { status, cookies } = await visit(EXPIRED);
    expect(status).toBe("unknown");
    expect(cookies).toEqual([]);
  });

  it("forgets the session when the server says it is over", async () => {
    loginServiceAnswers({ status: 400, body: { code: "refresh_token_not_found", message: "Invalid Refresh Token: Refresh Token Not Found" } });
    const { status, cookies } = await visit(EXPIRED);
    expect(status).toBe("out");
    expect(cookies).toMatchObject([{ name: COOKIE, value: "", options: { maxAge: 0 } }]);
  });
});

describe("other visitors", () => {
  it("is out without a session, and asks nobody", async () => {
    loginServiceAnswers({ status: 503 });
    expect((await visit(null)).status).toBe("out");
    expect(requests).not.toHaveBeenCalled();
  });

  it("is out with a token that can't be read", async () => {
    loginServiceAnswers({ status: 503 });
    expect((await visit({ ...LIVE, accessToken: "abc.def.ghi" })).status).toBe("out");
  });

  it("can't tell with a live session nobody can check, and keeps it", async () => {
    loginServiceAnswers({ status: 503 });
    const { status, cookies } = await visit(LIVE);
    expect(status).toBe("unknown");
    expect(cookies).toEqual([]);
  });

  it("is in with a live session", async () => {
    loginServiceAnswers({ status: 200, body: { id: "ana" } });
    const session = await visit(LIVE);
    expect(session.status).toBe("in");
    expect(await session.forgetIfOver()).toBe(false);
    expect(session.cookies).toEqual([]);
  });
});

describe("forgetIfOver, with a token that still verifies", () => {
  const visitThen = async (answer: Answer) => {
    loginServiceAnswers({ status: 200, body: { id: "ana" } });
    const session = await visit(LIVE);
    loginServiceAnswers(answer);
    const over = session.forgetIfOver();
    await vi.advanceTimersByTimeAsync(4000);
    return { over: await over, cookies: session.cookies };
  };

  it("forgets a session closed on another device", async () => {
    const { over, cookies } = await visitThen({ status: 403, body: { code: "session_not_found", message: "Session from session_id claim in JWT does not exist" } });
    expect(over).toBe(true);
    expect(cookies.at(-1)).toMatchObject({ name: COOKIE, value: "" });
  });

  it.each<[string, Answer]>([
    ["down", { status: 503 }],
    ["our key is refused", { status: 401, body: { message: "Invalid API key" } }],
    ["no answer at all", "never"],
  ])("keeps it when the login service fails: %s", async (_, answer) => {
    expect(await visitThen(answer)).toEqual({ over: false, cookies: [] });
  });
});
