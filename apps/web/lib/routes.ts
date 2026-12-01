/** Routes reachable without a session. */
const PUBLIC_PREFIXES = ["/login", "/signup", "/verify", "/forgot", "/reset", "/auth/", "/legal/", "/soon", "/welcome",
  // Token-authenticated (cron secret, feed token) or static PWA files.
  "/api/jobs/", "/api/calendar/", "/serwist/", "/manifest.webmanifest", "/icons/", "/~offline",
  // Bearer-authenticated API and MCP, their discovery documents and docs.
  "/api/v1/", "/mcp", "/.well-known/", "/docs/"] as const;
/** Auth screens a signed-in user should not see. */
const GUEST_ONLY = ["/login", "/signup", "/verify", "/forgot"] as const;

const matches = (pathname: string, prefixes: readonly string[]) =>
  prefixes.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));

export const isPublicPath = (pathname: string) => matches(pathname, PUBLIC_PREFIXES);
export const isGuestOnlyPath = (pathname: string) => matches(pathname, GUEST_ONLY);

/**
 * Only same-origin relative paths are allowed after login (no open redirect:
 * "//evil.com", "/\\evil.com" and absolute URLs fall back to "/").
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f]/.test(value)) return "/";
  return value;
}
