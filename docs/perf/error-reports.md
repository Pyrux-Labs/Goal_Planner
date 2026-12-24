# Error reports · free until something fails

Measured on 2026-12-24 with production builds, `NEXT_PUBLIC_SENTRY_DSN` set (a local fake Sentry) and the local Supabase. "Before" is `a0263a4` with the same DSN, which is what the next deploy would have shipped: the variable was missing in production until that day, so nothing had been reported yet.

| | Before | After (`lib/telemetry`) |
|---|---|---|
| Browser SDK on a normal visit (gzip) | 159.5 KB, on every visit | **0** |
| Browser SDK once something fails (gzip) | 159.5 KB | 22.0 KB, one lazy chunk |
| Server start, median of 4 alternated runs | 734 ms · 272 MB | **623 ms · 257 MB** |
| Copy kept for offline use when signed in | 66 files, 2135 KB | 63 files, 1965 KB |

1446 KB of that offline copy are 20 landing images nobody needs once signed in: next step.

What gets reported, all checked against the fake Sentry:

- Browser: errors of our own code (not of extensions, not a lost connection), a screen that fails to render. At most 20 per page.
- Server: failed renders, API, MCP and payment webhooks, and any answer the database should never give (`dbFetch`). The same failure in the same place counts once every 5 minutes.
- Never: email, name, IP, cookies, tokens, addresses with ids or the content of a task. Reports go through `/api/errors`, so the browser only talks to our own domain.

8 normal screens send 0 reports. The whole e2e suite sends 1: the Mercado Pago failure that its own test forces.

## A failure is not a sign-out

Found while testing with the database off. The cookie of a closed session keeps verifying locally until it expires (up to 1 h), and any failed read of the profile sent the person to `/login`, which sent them back to `/`:

| Local production build | Before | After |
|---|---|---|
| Session closed on another device | endless redirects | 1 redirect, sign in |
| Account deleted on another device | endless redirects | 1 redirect, sign in |
| Database down | endless redirects | error screen, works again on its own |
| Login service down, saturated or refusing our key, and the token expired | signed out for good | error screen, session kept |
| The same answers to the refresh an open page makes by itself | "session expired", signed out | nothing to see, it tries again |
| Signing out with the login service down | still signed in | signed out in 0.1 s, this device only |
| "Retry" on the error screen, database back | same error, nothing was asked again | asks again |
| API, MCP with a good token, database down | 401 `invalid_token` | 500 |
| Calendar feed, database down | 404 | 500 |
