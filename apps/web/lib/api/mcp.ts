import "server-only";
import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { serverEnv } from "@/lib/env";
import { reportServerError } from "@/lib/telemetry/server";
import { ApiError } from "./errors";
import { OPERATIONS, operation } from "./operations";
import { resolvePrincipal, resourceMetadataUrl, takeRateLimit, type Principal } from "./principal";

const INSTRUCTIONS = `Goal Planner is the user's personal planner: goals, tasks, habits (some measured, like weight) and events, with repeating series.
- Start with get_agenda for "what do I have…" questions; dates are in the user's time zone.
- Occurrences are identified by item_id + occurrence (the original date). Use them with complete and move_item.
- create_item accepts natural language in Spanish or English via \`text\`.
- Every write returns action_id; offer undo when the user changes their mind.`;

function buildServer(p: Principal) {
  const server = new McpServer({ name: "goal-planner", title: "Goal Planner", version: "1.0.0" }, { instructions: INSTRUCTIONS });
  for (const op of OPERATIONS.map((o) => operation(o.name))) {
    // Read-only connections don't even see write tools.
    if (op.write && p.access !== "read_write") continue;
    server.registerTool(
      op.name,
      {
        title: op.title,
        description: op.description,
        inputSchema: op.input,
        annotations: {
          readOnlyHint: !op.write,
          destructiveHint: op.name.startsWith("delete"),
          idempotentHint: !op.write || op.name === "complete",
          openWorldHint: false,
        },
      },
      async (args: unknown) => {
        try {
          const parsed = op.input.parse(args);
          const result = await op.run(p, parsed);
          return {
            content: [{ type: "text" as const, text: JSON.stringify(result) }],
            structuredContent: typeof result === "object" && result !== null && !Array.isArray(result) ? (result as Record<string, unknown>) : { result },
          };
        } catch (error) {
          if (!(error instanceof ApiError || error instanceof ZodError)) reportServerError(error, { place: `mcp/${op.name}`, kind: "api" });
          const message = error instanceof ApiError ? `${error.code}: ${error.message}` : error instanceof Error ? error.message : "error";
          return { isError: true, content: [{ type: "text" as const, text: message }] };
        }
      },
    );
  }
  return server;
}

function unauthorized(origin: string, error: ApiError) {
  return NextResponse.json(
    { error: error.code, error_description: error.message },
    {
      status: error.status,
      headers:
        error.status === 401
          ? { "WWW-Authenticate": `Bearer error="${error.code}", resource_metadata="${resourceMetadataUrl(origin)}/mcp"` }
          : error.status === 429
            ? { "Retry-After": "60" }
            : {},
    },
  );
}

/** Streamable HTTP MCP endpoint (2026-07-28, with the stateless 2025 fallback). */
export async function handleMcp(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  let principal: Principal;
  try {
    principal = await resolvePrincipal(request);
    if (!(await takeRateLimit(principal, serverEnv.apiRateLimit))) throw new ApiError(429, "rate_limited", "Too many requests");
  } catch (error) {
    if (error instanceof ApiError) return unauthorized(origin, error);
    throw error;
  }
  const handler = createMcpHandler(() => buildServer(principal), { legacy: "stateless", responseMode: "json" });
  return handler.fetch(request, {
    authInfo: { token: "redacted", clientId: principal.actorId, scopes: [principal.access] },
  });
}
