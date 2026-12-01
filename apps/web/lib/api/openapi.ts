import "server-only";
import { z } from "zod";
import { operation } from "./operations";
import { ROUTES } from "./rest";

type JsonSchema = Record<string, unknown>;

const schemaOf = (s: z.ZodType): JsonSchema => {
  const out = z.toJSONSchema(s, { io: "input", unrepresentable: "any" }) as JsonSchema;
  delete out.$schema;
  return out;
};

/** Body schema without the fields that travel in the path. */
function bodySchema(input: z.ZodType, pathParams: readonly string[]): JsonSchema {
  const schema = schemaOf(input);
  const props = schema.properties;
  if (typeof props === "object" && props !== null) {
    for (const p of pathParams) delete (props as Record<string, unknown>)[p];
    if (Array.isArray(schema.required)) schema.required = (schema.required as string[]).filter((r) => !pathParams.includes(r));
  }
  return schema;
}

const errorSchema = {
  type: "object",
  properties: {
    error: {
      type: "object",
      properties: { code: { type: "string" }, message: { type: "string" }, issues: { type: "array", items: {} } },
      required: ["code", "message"],
    },
  },
  required: ["error"],
};

/** OpenAPI 3.1 generated from the same Zod schemas the routes validate with. */
export function openApiDocument(origin: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of ROUTES) {
    const op = operation(route.op);
    const pathParams = [...route.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "");
    const parameters = [
      ...pathParams.map((name) => ({ name, in: "path", required: true, schema: { type: "string", format: "uuid" } })),
      ...(route.query ?? []).map((name) => ({ name, in: "query", required: route.method === "GET" && name !== "q" ? true : name === "q", schema: { type: "string" } })),
      ...(op.write
        ? [{ name: "Idempotency-Key", in: "header", required: false, description: "Retry-safe writes: the same key + body returns the first response.", schema: { type: "string", minLength: 8, maxLength: 200 } }]
        : []),
    ];
    paths[route.path] = {
      ...paths[route.path],
      [route.method.toLowerCase()]: {
        operationId: route.op,
        summary: route.summary,
        description: op.description,
        tags: [op.write ? "write" : "read"],
        security: [{ bearer: op.write ? ["read_write"] : ["read"] }],
        parameters,
        ...(route.method === "POST" || route.method === "PATCH"
          ? { requestBody: { required: true, content: { "application/json": { schema: bodySchema(op.input, pathParams) } } } }
          : {}),
        responses: {
          [String(route.status ?? 200)]: { description: op.write ? "Done. Writes include `action_id` for /undo." : "OK", content: { "application/json": { schema: {} } } },
          "400": { description: "Invalid input", content: { "application/json": { schema: errorSchema } } },
          "401": { description: "Missing or invalid token", content: { "application/json": { schema: errorSchema } } },
          "403": { description: "Read-only token", content: { "application/json": { schema: errorSchema } } },
          "404": { description: "Not found", content: { "application/json": { schema: errorSchema } } },
          "429": { description: "Rate limited (see Retry-After)", content: { "application/json": { schema: errorSchema } } },
        },
      },
    };
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "Goal Planner API",
      version: "1.0.0",
      description:
        "Manage goals, tasks, habits and events. Authenticate with a personal token (`gp_…`, Settings → Connections) or an OAuth access token. Every write returns an `action_id` that `/undo` reverts. The same capabilities are available over MCP at `/mcp`.",
    },
    servers: [{ url: `${origin}/api/v1` }],
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "Personal token (gp_…) or OAuth access token" } },
    },
    paths,
  };
}
