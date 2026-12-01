import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";

/**
 * RFC 9728 Protected Resource Metadata: tells MCP clients that /mcp (and
 * the REST API) accept tokens from the Supabase OAuth server.
 */
export async function GET(request: Request, ctx: RouteContext<"/.well-known/oauth-protected-resource/[[...path]]">) {
  const origin = new URL(request.url).origin;
  const path = (await ctx.params).path?.join("/");
  return NextResponse.json(
    {
      resource: path ? `${origin}/${path}` : origin,
      authorization_servers: [`${serverEnv.supabaseUrl}/auth/v1`],
      bearer_methods_supported: ["header"],
      scopes_supported: ["read", "read_write"],
      resource_name: "Goal Planner",
      resource_documentation: `${origin}/docs/connect`,
    },
    { headers: { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" } },
  );
}
