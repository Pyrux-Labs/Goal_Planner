# CLAUDE.md

Goal Planner — personal planner (goals, tasks, measurable habits, events) with a calendar, stats, social circles and an MCP/REST API so personal AIs can manage it. Production: https://www.goalplanner.com.ar

## Status: v2.0 rewrite in progress

- **v1.0 is frozen**: tag `v1.0` + branch `v1` (Next 16.2, client-side Supabase, no tests). Do not commit to `v1`. Old `Alpha_1.0` tag and `goal_planner_alpha` branch are untouched history.
- **v2 plan and phase status:** `docs/PLAN-v2.md` (source of truth; update its "Estado" table at the end of every phase).
- **Performance baseline:** `docs/perf/v1-baseline.md`. Every phase PR adds before/after numbers.
- While v2 is built, `main` serves only a static "coming soon" page in production. Phases deploy to `staging.goalplanner.com.ar`.

## Working rules (Pyrux conventions)

- pnpm only (no npm/yarn). Node ≥ 22 (Vercel runs Node 26).
- TypeScript strict + `noUncheckedIndexedAccess`. Never `any`, `as any`, `@ts-ignore`.
- Design system: `apps/web/DESIGN.md` (tokens, type, radii, layout, anti-generic rules); product context `apps/web/PRODUCT.md`. ESLint blocks arbitrary radii, hex in `className` and `max-w-xl` in app pages; CI runs `impeccable detect`.
- Tailwind for everything. Semantic tokens (`bg-surface`, `text-muted`, `text-accent-text`…) live in `apps/web/app/globals.css`; raw hex values only there. Dark is default, light via `data-theme="light"` (next-themes).
- Animations with `motion` (Framer Motion); never `useEffect` for animation or data fetching.
- `"use client"` only with real interactivity. Mobile first.
- Every phase ends green: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`, then deploy. Never break production.
- Dependencies pinned to exact latest stable versions; if two are incompatible, pin the newest compatible one and document it in `docs/PLAN-v2.md` (e.g. `typescript` 6.0.3 because typescript-eslint requires <6.1).
- Database changes only via `supabase/migrations` (never the dashboard). Regenerate types with `supabase gen types`.

## Layout

```
apps/web/            Next 16 app (@gp/web)
  app/               routes; / = app shell (signed out: landing at app/welcome via proxy rewrite), /soon = coming-soon page
  components/        UI (server components unless they need interactivity)
  i18n/, messages/   next-intl without URL prefixes: locale from NEXT_LOCALE cookie, else Accept-Language (es default, en)
  lib/env.ts         Zod-validated server env (LAUNCH_MODE, SENTRY_DSN, NEXT_PUBLIC_SUPABASE_*, AUTH_GOOGLE/AUTH_APPLE flags)
  lib/supabase/      server.ts (cookies, getUserId), browser.ts, proxy.ts (session refresh); lib/profile.ts getViewer()
  proxy.ts           CSP nonce + LAUNCH_MODE gate + session refresh; private routes → /login?next= (public list in lib/routes.ts)
  scripts/           screenshots.mjs (landing/README captures from the seed) and demo-gif.mjs (README GIF)
  e2e/               Playwright (desktop AR, iPhone Madrid, Pixel Auckland) + axe
packages/core/       @gp/core: framework-free domain logic + Vitest (recurrence/expandSeries, buildAgenda, repeat presets, quick-add parser, streaks, Zod schemas, dates)
packages/db/         @gp/db: generated database.types.ts (`pnpm db:types`, CI diffs it) + row/function type helpers
supabase/            config.jsonc (local ports 546xx), migrations/, tests/ (pgTAP), seed.sql (dev users gino@/ana@dev.local, password123)
docs/                PLAN-v2.md (status), perf/, v1/db-snapshot.sql (reference only)
.github/             CI (quality, database, e2e, secrets) + Dependabot
```

## Environments

| Env | Web | Database | LAUNCH_MODE |
|---|---|---|---|
| Local | `pnpm dev` | `pnpm db:start` (Docker, ports 546xx; tanda uses 543xx/544xx) | live (set in shell) |
| Preview / staging | PR previews, `staging.goalplanner.com.ar` (branch `staging`) | Supabase `goal-planner-staging` (`fzyswfbbdblgkktugpea`) | live |
| Production | `www.goalplanner.com.ar` (branch `main`) | not created yet (free-tier limit, see plan) | soon |

Vercel project root directory is `apps/web`. Local DB passwords for the cloud projects live in `.env.supabase.local` (gitignored).

## Gotchas

- `withSentryConfig` comes from `@sentry/nextjs/config` in Sentry 11 (not the package root).
- `apps/web` must not be `"type": "module"`: Next compiles `next.config.ts` to CJS.
- `exactOptionalPropertyTypes` is on: build option objects with conditional spreads instead of passing `undefined`.
- WebKit (iPhone project) does not run on Arch; CI runs it on Ubuntu. Locally: `pnpm e2e --project desktop-ar --project pixel-auckland`.
- pnpm 12 blocks dependency build scripts unless listed under `allowBuilds` in `pnpm-workspace.yaml`.
- Data model: `items` stores *series* (local `dtstart` + `tzid` + RFC 5545 `rrule`), never occurrences. Occurrences come from `expandSeries` in `@gp/core`; entries/exceptions are keyed by the occurrence's original local date. All-day items are floating (expanded in UTC).
- Writes go through the Postgres domain functions (`create_item`, `update_item(scope)`, `set_entry`…), which return `{action_id}` for `undo()`. Errors: `28000` unauthenticated, `P0002` not found, `22023` invalid input.
- A whole pgTAP file runs in one transaction: action ids come from `private.begin_action`, not `txid_current()`, so undo works there too.
- Auth uses 6-digit codes, not links (`supabase/templates`). Local emails land in Mailpit (http://127.0.0.1:54624); e2e reads them through its API. `apps/web/.env.local` (gitignored) holds the local Supabase URL/keys.
- Day data: `lib/agenda.ts` (fetch, paginated) → `buildAgenda` in `@gp/core` (pure, tested; shared with apps/mobile). Item form ⇄ payloads and scope rules live in `lib/item-form.ts` (pure). The quick-add parser is imported only through `@gp/core/quick-add`, dynamically, to keep chrono out of the main bundle.
- Next 16 keeps the previous route mounted but hidden (`<Activity>`): in e2e filter locators with `:visible` / `filter({ visible: true })` after client navigations. Week grid placement classes (`row-start-*`…) are safelisted with `@source inline` in globals.css.
- Goal colors are palette names (`lib/goal-colors.ts`), never hex; no inline `style`.
- PostgREST caps responses at 1000 rows: paginate (`.range`) anything that can grow (see `app/api/export`).
- New tables need an explicit `grant all … to service_role`: the RLS migration's `grant all on all tables` only covered tables that existed then (pgTAP 050 checks it).
- The service worker lives in `worker/sw.ts` (own tsconfig, WebWorker lib), built by `@serwist/turbopack` in `app/serwist/[path]/route.ts`. `web-push` 4 is ESM-only: use named imports.
- Recurrence expands in wall-clock time and then attaches the zone, so DST-skipped local times shift forward instead of vanishing. Reminders: `nextFire`/`outsideQuietHours` in `@gp/core`, job in `lib/reminders-job.ts`.
- API/MCP: every capability is one entry in `lib/api/operations.ts`; REST (`lib/api/rest.ts`), MCP (`lib/api/mcp.ts`) and OpenAPI are generated from it. Calls go through `api_call()` as `service_role`, which switches to `authenticated` for the rest of the transaction (in pgTAP: `reset role; set local role service_role;` before each call). OAuth consent flow: Supabase redirects to `site_url` + `/oauth/consent`.
- Social visibility lives in SECURITY DEFINER helpers (`private.are_friends`, `blocked_between`, `can_view_item`) and functions (`friend_feed`, `profile_card`…); other people's profiles are never selectable directly. "X is done" pushes: trigger → `social_pushes` → the same per-minute job as reminders.
- Payments: only webhooks credit (`record_purchase`, service_role, idempotent and monotonic). MP's notification body is never trusted: the route fetches the payment from MP's API (`MP_API_URL`, mocked in e2e on port 54699). `paywall_enabled` in `app_config` stays false until launch.
- `supabase test db` needs `pnpm db:reset` first after editing a migration (it does not re-apply them).

## Commands

```bash
pnpm install
pnpm dev                 # http://localhost:3000 (LAUNCH_MODE=live pnpm dev to see the app)
pnpm check               # typecheck + lint + test + build (turbo)
pnpm e2e                 # Playwright against a production build
pnpm db:start && pnpm db:test   # local Supabase + pgTAP
pnpm knip                # dead code / unused deps
```
