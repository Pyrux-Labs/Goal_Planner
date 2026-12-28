import { createHash, randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { signedInUser } from "./support";

const A11Y_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54621";

test.skip(({ isMobile }) => isMobile, "API flows run once, on desktop");

async function createToken(page: Page, name: string, scope: "read" | "read_write") {
  await page.goto("/settings/connections");
  await page.locator("main:visible").getByLabel(/^(nombre|name)$/i).fill(name);
  await page.locator("main:visible").getByLabel(/^(acceso|access)$/i).selectOption(scope);
  await page.getByRole("button", { name: /crear token|create token/i }).click();
  const value = await page.locator("main:visible").getByLabel(/creado|created/i).inputValue();
  expect(value).toMatch(/^gp_[\w-]{43}$/);
  return value;
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const tomorrow = () => new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

async function mcp(request: APIRequestContext, token: string, method: string, params: Record<string, unknown> = {}) {
  const res = await request.post("/mcp", {
    headers: { ...auth(token), accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
    data: { jsonrpc: "2.0", id: 1, method, params },
  });
  expect(res.status()).toBe(200);
  // Stateless 2025-era requests may be answered as a one-event SSE stream.
  const text = await res.text();
  const json = text.startsWith("{") ? text : (/^data: (.+)$/m.exec(text)?.[1] ?? "{}");
  return JSON.parse(json) as { result?: { tools?: { name: string }[]; content?: { text: string }[]; isError?: boolean } };
}

test("REST: tokens, idempotency, read-only scope, undo and the OpenAPI contract", async ({ page, request }) => {
  await signedInUser(page, "api");
  const rw = await createToken(page, "Script", "read_write");
  const ro = await createToken(page, "Solo lectura", "read");

  const anonymous = await request.get("/api/v1/goals");
  expect(anonymous.status()).toBe(401);
  expect(anonymous.headers()["www-authenticate"]).toContain("resource_metadata=");
  expect((await request.get("/api/v1/goals", { headers: auth("gp_nope") })).status()).toBe(401);

  const body = { text: "Dentista mañana a las 10" };
  const key = { "idempotency-key": `e2e-${randomBytes(8).toString("hex")}` };
  const first = await request.post("/api/v1/items", { headers: { ...auth(rw), ...key }, data: body });
  expect(first.status()).toBe(201);
  const created = (await first.json()) as { action_id: number };
  const replay = await request.post("/api/v1/items", { headers: { ...auth(rw), ...key }, data: body });
  expect(replay.headers()["idempotent-replayed"]).toBe("true");
  expect(await replay.json()).toEqual(created);
  expect((await request.post("/api/v1/items", { headers: { ...auth(rw), ...key }, data: { text: "Otra cosa" } })).status()).toBe(422);

  const day = tomorrow();
  const agenda = await request.get(`/api/v1/agenda?from=${day}&to=${day}`, { headers: auth(ro) });
  expect(agenda.ok()).toBe(true);
  const items = ((await agenda.json()) as { days: { items: { title: string; time: string | null }[] }[] }).days[0]?.items ?? [];
  expect(items).toEqual([expect.objectContaining({ title: "Dentista", time: "10:00" })]);

  const denied = await request.post("/api/v1/items", { headers: auth(ro), data: { text: "No" } });
  expect(denied.status()).toBe(403);
  const invalid = await request.post("/api/v1/items", { headers: auth(rw), data: { item: { kind: "nope" } } });
  expect(invalid.status()).toBe(400);
  expect(((await invalid.json()) as { error: { issues: unknown[] } }).error.issues.length).toBeGreaterThan(0);

  // The last day of a COUNT rule is worked out here: the database can't.
  const single = await request.post("/api/v1/items", { headers: auth(rw), data: { item: { kind: "task", title: "Curso", dtstart: "2027-01-01" } } });
  const course = `/api/v1/items/${((await single.json()) as { item: { id: string } }).item.id}`;
  const repeat = (rrule: string) => request.patch(course, { headers: auth(rw), data: { patch: { rrule } } });
  expect(await (await repeat("FREQ=DAILY;COUNT=5")).json()).toMatchObject({ item: { series_end: "2027-01-05" } });
  expect(await (await repeat("FREQ=DAILY;COUNT=10")).json()).toMatchObject({ item: { series_end: "2027-01-10" } });
  expect((await repeat("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=31;COUNT=5")).status()).toBe(400);
  expect((await request.delete(course, { headers: auth(rw) })).ok()).toBe(true);

  expect((await request.post("/api/v1/undo", { headers: auth(rw), data: { action_id: created.action_id } })).ok()).toBe(true);
  const after = await request.get(`/api/v1/agenda?from=${day}&to=${day}`, { headers: auth(rw) });
  expect(((await after.json()) as { days: { items: unknown[] }[] }).days[0]?.items).toEqual([]);

  // The download leaves out what is in the trash, goals too.
  const exported = async () => ((await (await page.request.get("/api/export?format=json")).json()) as { goals: { title: string }[] }).goals.map((g) => g.title);
  const goal = await request.post("/api/v1/goals", { headers: auth(rw), data: { goal: { title: "Correr", start_date: "2027-01-01", end_date: "2027-03-01" } } });
  expect(goal.status()).toBe(201);
  expect(await exported()).toEqual(["Correr"]);
  expect((await request.delete(`/api/v1/goals/${((await goal.json()) as { goal: { id: string } }).goal.id}`, { headers: auth(rw) })).ok()).toBe(true);
  expect(await exported()).toEqual([]);

  // Settings history shows the token's writes, already undone.
  await page.goto("/settings/connections");
  await page.getByRole("listitem").filter({ hasText: "Script" }).getByText(/historial|history/i).click();
  await expect(page.getByText(/deshecho|undone/i).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
  expect(results.violations).toEqual([]);

  const doc = (await (await request.get("/api/v1/openapi.json")).json()) as { openapi: string; paths: Record<string, Record<string, { operationId: string }>> };
  expect(doc.openapi).toBe("3.1.0");
  const ids = Object.values(doc.paths).flatMap((p) => Object.values(p).map((o) => o.operationId));
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toEqual(expect.arrayContaining(["get_agenda", "create_item", "move_item", "complete", "undo"]));
});

test("the history says why a change can't be undone yet", async ({ page, request }) => {
  await signedInUser(page, "hist");
  const token = await createToken(page, "Script", "read_write");
  const created = await request.post("/api/v1/items", { headers: auth(token), data: { text: "Dentista mañana a las 10" } });
  const { item } = (await created.json()) as { item: { id: string } };
  const renamed = await request.patch(`/api/v1/items/${item.id}`, { headers: auth(token), data: { patch: { title: "Dentista nuevo" } } });
  expect(renamed.ok()).toBe(true);

  await page.goto("/settings/connections");
  await page.getByRole("listitem").filter({ hasText: "Script" }).getByText(/historial|history/i).click();
  const undo = page.getByRole("button", { name: /^(deshacer|undo) dentista/i });
  await expect(undo).toHaveCount(2);
  // The oldest one first: the new name is on top of it.
  await undo.last().click();
  await expect(page.getByRole("alert").filter({ hasText: /algo cambió después|something changed/i })).toBeVisible();
  await expect(undo).toHaveCount(2);
  await undo.first().click();
  await expect(undo).toHaveCount(1);
  // Nothing newer is left on the item, so its creation can go too.
  await undo.first().click();
  await expect(undo).toHaveCount(0);
});

test("rate limit answers 429 with Retry-After", async ({ page, request }) => {
  await signedInUser(page, "rate");
  const token = await createToken(page, "Ráfaga", "read");
  const statuses: number[] = [];
  for (let i = 0; i < 45; i++) statuses.push((await request.get("/api/v1/goals", { headers: auth(token) })).status());
  expect(statuses.slice(0, 40).every((s) => s === 200)).toBe(true);
  const limited = await request.get("/api/v1/goals", { headers: auth(token) });
  expect(limited.status()).toBe(429);
  expect(limited.headers()["retry-after"]).toBe("60");
});

test("MCP with a personal token: tools follow the token's access", async ({ page, request }) => {
  await signedInUser(page, "mcp");
  const rw = await createToken(page, "Claude Code", "read_write");
  const ro = await createToken(page, "Lector", "read");

  const init = await mcp(request, rw, "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "e2e", version: "1" },
  });
  expect(init.result).toBeDefined();

  const all = (await mcp(request, rw, "tools/list")).result?.tools?.map((t) => t.name) ?? [];
  expect(all).toEqual(expect.arrayContaining(["get_agenda", "create_item", "complete", "undo"]));
  const readOnly = (await mcp(request, ro, "tools/list")).result?.tools?.map((t) => t.name) ?? [];
  expect(readOnly).toContain("get_agenda");
  expect(readOnly).not.toContain("create_item");

  const created = await mcp(request, rw, "tools/call", { name: "create_item", arguments: { text: "Leer 30 minutos mañana a las 22" } });
  expect(created.result?.isError).toBeFalsy();
  const day = tomorrow();
  const agenda = await mcp(request, ro, "tools/call", { name: "get_agenda", arguments: { from: day, to: day } });
  expect(agenda.result?.content?.[0]?.text).toMatch(/"title":"Leer","all_day":false,"time":"22:00","end_time":"22:30"/);

  expect((await request.post("/mcp", { data: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).headers()["www-authenticate"]).toContain(
    "oauth-protected-resource/mcp",
  );
  const meta = (await (await request.get("/.well-known/oauth-protected-resource/mcp")).json()) as { resource: string; authorization_servers: string[] };
  expect(meta.resource).toMatch(/\/mcp$/);
  expect(meta.authorization_servers[0]).toContain("/auth/v1");
});

test("OAuth: an AI client registers, the user picks read-only, and MCP honours it", async ({ page, request }) => {
  await signedInUser(page, "oauth");
  const origin = new URL(page.url()).origin;
  const redirectUri = `${origin}/oauth-e2e-callback`;
  const reg = await request.post(`${SUPABASE}/auth/v1/oauth/clients/register`, {
    data: { client_name: "Asistente E2E", redirect_uris: [redirectUri], token_endpoint_auth_method: "none", grant_types: ["authorization_code"], response_types: ["code"] },
  });
  expect(reg.ok()).toBe(true);
  const { client_id: clientId } = (await reg.json()) as { client_id: string };

  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authorize = new URL(`${SUPABASE}/auth/v1/oauth/authorize`);
  for (const [k, v] of Object.entries({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "xyz" })) {
    authorize.searchParams.set(k, v);
  }
  // Supabase sends the user to site_url + /oauth/consent (port 3000 locally): follow it on the server under test.
  const toConsent = await request.get(authorize.toString(), { maxRedirects: 0 });
  const consent = new URL(toConsent.headers().location ?? "");
  expect(consent.pathname).toBe("/oauth/consent");
  await page.goto(`/oauth/consent${consent.search}`);
  await expect(page.getByRole("heading", { name: /asistente e2e/i })).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(A11Y_TAGS).analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole("radio", { name: /solo leer|read only/i }).check();
  await page.getByRole("button", { name: /permitir|allow/i }).click();
  await page.waitForURL(/oauth-e2e-callback\?/);
  const code = new URL(page.url()).searchParams.get("code");
  expect(code).toBeTruthy();

  const tokenRes = await request.post(`${SUPABASE}/auth/v1/oauth/token`, {
    form: { grant_type: "authorization_code", code: code ?? "", redirect_uri: redirectUri, client_id: clientId, code_verifier: verifier },
  });
  expect(tokenRes.ok()).toBe(true);
  const { access_token: accessToken } = (await tokenRes.json()) as { access_token: string };

  const tools = (await mcp(request, accessToken, "tools/list")).result?.tools?.map((t) => t.name) ?? [];
  expect(tools).toContain("get_agenda");
  expect(tools).not.toContain("create_item");

  // The same token straight at the database: nothing, not even reading.
  const direct = { ...auth(accessToken), apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "" };
  expect((await request.get(`${SUPABASE}/rest/v1/items?select=id`, { headers: direct })).status()).toBe(403);
  expect((await request.post(`${SUPABASE}/rest/v1/rpc/delete_account`, { headers: direct, data: {} })).status()).toBe(403);

  await page.goto("/settings/connections");
  await expect(page.getByText("Asistente E2E", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: /^(revocar|revoke)$/i }).first().click();
  await expect(page.getByText(/revocada|revoked/i)).toBeVisible();
  expect((await request.post("/mcp", { headers: { ...auth(accessToken), accept: "application/json, text/event-stream" }, data: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).status()).toBe(401);
});
