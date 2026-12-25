import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/env";
import { isGuestOnlyPath, isPublicPath } from "@/lib/routes";
import { refreshSession } from "@/lib/supabase/proxy";

const SOON_PATH = "/soon";
const WELCOME_PATH = "/welcome";

function buildCsp(nonce: string, isDev: boolean, isHttps: boolean, supabaseOrigin: string): string {
  const supabase = supabaseOrigin ? ` ${supabaseOrigin}` : "";
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // next/font and Tailwind emit inline <style>; nonce-only styles break hydration of style attrs.
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    // Google Identity Services (sign-in button): its iframe and token requests.
    "frame-src https://accounts.google.com/gsi/",
    `img-src 'self' blob: data:${supabase}`,
    "font-src 'self'",
    `connect-src 'self'${supabase} https://*.supabase.co wss://*.supabase.co https://accounts.google.com/gsi/`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  // WebKit applies this even on http://localhost (Chromium exempts it), which blocks all CSS in local e2e.
  if (isHttps) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

export async function proxy(request: NextRequest) {
  const { launchMode, supabaseUrl, supabaseKey } = serverEnv;
  const { pathname, search } = request.nextUrl;

  if (launchMode === "live" && pathname === SOON_PATH) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  // Session: refresh cookies and gate private routes (never "empty data" for a signed-out user).
  let sessionCookies: { name: string; value: string; options: object }[] = [];
  // Signed-out visitors get the landing page at "/" (the URL stays "/").
  let rewrite: string | null = launchMode === "soon" && pathname !== SOON_PATH ? SOON_PATH : null;
  if (launchMode === "live" && supabaseUrl && supabaseKey) {
    const session = await refreshSession(request, supabaseUrl, supabaseKey);
    sessionCookies = session.cookies;
    const redirectTo = (target: URL) => {
      const res = NextResponse.redirect(target);
      for (const c of sessionCookies) res.cookies.set(c.name, c.value, c.options);
      return res;
    };
    // Actions check the session by themselves and answer with their own redirect: one sent from here reads as a failure.
    const isAction = request.method === "POST" && request.headers.has("next-action");
    const status = isAction ? null : session.status;
    // "unknown" (the login service failed) goes through: private pages show their error screen, never a sign-in form.
    if (status === "out" && pathname === "/") {
      rewrite = WELCOME_PATH;
    } else if (status === "out" && !isPublicPath(pathname)) {
      const login = new URL("/login", request.url);
      login.searchParams.set("next", pathname + search);
      return redirectTo(login);
    }
    // Only a live session leaves the sign-in screens: with one closed elsewhere, "/" and "/login" would redirect to each other.
    if (status === "in" && isGuestOnlyPath(pathname) && !(await session.forgetIfOver())) {
      return redirectTo(new URL("/", request.url));
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(
    nonce,
    process.env.NODE_ENV === "development",
    request.nextUrl.protocol === "https:",
    originOf(supabaseUrl),
  );

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = rewrite
    ? NextResponse.rewrite(new URL(rewrite, request.url), { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } });

  for (const c of sessionCookies) response.cookies.set(c.name, c.value, c.options);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
