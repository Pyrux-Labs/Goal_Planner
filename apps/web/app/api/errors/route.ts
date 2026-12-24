import { handleTunnelRequest } from "@sentry/nextjs";

const MAX_BYTES = 256 * 1024;

/**
 * Browser error reports go through our own domain, so content blockers don't
 * eat them. The request is rebuilt because the SDK would forward the visitor's
 * IP address and the page they were on.
 */
export async function POST(request: Request): Promise<Response> {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return new Response(null, { status: 404 });
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return new Response(null, { status: 413 });
  const clean = new Request(request.url, {
    method: "POST",
    body,
    headers: { "content-length": String(body.byteLength), "user-agent": request.headers.get("user-agent") ?? "" },
  });
  return handleTunnelRequest(clean, { allowedDsns: [dsn] });
}
