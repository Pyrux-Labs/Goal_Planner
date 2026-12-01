# F11 audit: accessibility, Lighthouse and security

Measured on 2026-12-01 against a local production build (`pnpm build && LAUNCH_MODE=live pnpm start`). Lighthouse 13.6.0 with Playwright's Chromium, default mobile profile (simulated slow 4G, 4× CPU), signed in as the seed user for the app screens.

## Lighthouse (mobile)

| Page | Perf | A11y | Best practices | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| `/` landing (signed out) | 93 | 100 | 100 | 100 | 3.2 s | 55 ms | 0 |
| `/` landing, `--preset=desktop` | 100 | 100 | 100 | 100 | 0.7 s | 0 ms | 0 |
| `/login` | 100 | 100 | 100 | 100 | 1.1 s | 74 ms | 0 |
| `/` today (signed in) | 99 | 100 | 100 | 100 | 0.8 s | 95 ms | 0 |
| `/calendar` | 99 | 100 | 100 | 100 | 0.8 s | 114 ms | 0 |
| `/stats` | 100 | 100 | 100 | 100 | 0.8 s | 80 ms | 0 |
| `/friends` | 100 | 100 | 100 | 100 | 0.8 s | 52 ms | 0 |

**v1 vs v2 landing (mobile):** performance 74 → 93, accessibility 89 → 100, LCP 26.5 s → 3.2 s, page weight 5044 KiB → 381 KiB.

The mobile landing falls short of the ≥95 goal. Its LCP element is the hero screenshot, which is only 19 KiB (served by `next/image` at 640w webp). The time goes to the simulated download of the framework JS that competes with the image on slow 4G; a lower quality setting or AVIF made no difference (93 / 90 across runs). The next step would be trimming what every page ships: the root `NextIntlClientProvider` serializes all messages into each page, and the shared 130 KiB chunk (probably the Sentry client) deserves a look. Both are left as a follow-up in TODO.md.

## Accessibility

- `e2e/a11y.spec.ts`: axe (WCAG 2.2 AA) on every key screen in **both themes**, on desktop and Pixel, plus the public screens. Contrast is checked in light and dark.
- Fixed in this phase:
  - the week grid's scroll area and the code blocks in `/docs/connect` were scrollable but not focusable (`scrollable-region-focusable`); they are now focusable regions with a visible focus ring.
  - On phones (360 px) the week headers overlapped ("1mié"); weekday and number now stack.
  - In the desktop header, "Goal Planner" wrapped onto two lines.
- Keyboard and screen reader behaviour per screen was covered phase by phase (roving focus in the month grid, Alt+arrows to move blocks in the week). A manual VoiceOver/TalkBack pass on real devices is still pending for Gino.

## Security review of the new surface

- **Landing at `/`:** a proxy rewrite to `/welcome` only for requests without a session. It is a server component with no data access, and the CSP nonce is preserved. Signed-in users still get the app at `/`.
- **Deep links while signed out:** private links now always carry `?next=` (including `/?d=…`, which shows the landing). `safeNext` keeps blocking open redirects.
- **Screenshots and GIF:** taken from the local seed account only; no real data.
- Phases F7–F10 were reviewed when they were built: webhooks verified by HMAC and re-fetched, tokens stored hashed, RLS plus SECURITY DEFINER helpers with pgTAP per visibility case, and rate limits with idempotency keys on the API.
