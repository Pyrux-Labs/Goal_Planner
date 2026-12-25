# Goal Planner

A personal planner where a goal for the year turns into daily habits, tasks and events in one calendar. You add things the way you'd say them ("dentist Thursday at 10"), check them off, and watch your year fill up like a night sky. It also exposes an MCP server and a REST API, so your own AI assistant can manage it for you.

**Live:** [goalplanner.com.ar](https://www.goalplanner.com.ar) · **API docs:** [/docs/api](https://www.goalplanner.com.ar/docs/api) · A [Pyrux](https://pyrux.com.ar) project

<p>
  <img src="docs/img/demo.gif" width="240" alt="Demo: checking off a habit, adding an event by typing a sentence, the calendar and the stats">
  <img src="docs/img/today.webp" width="240" alt="Today on a phone: habits and the day's agenda">
</p>

<img src="docs/img/today-desktop.webp" alt="Today on a computer: agenda timeline, habits and goals with progress" width="760">

<img src="docs/img/stats.webp" alt="Stats: the year sky and completion by habit" width="760">

## What it does

- **One calendar for everything.** Tasks, events and habits, each repeating with any RFC 5545 rule. Month and week views on desktop, a swipeable day on phones. Drag to move; edits ask "only this one / this and following / all"; every write can be undone.
- **Quick add in Spanish and English.** "gym lun mie vie 19hs" becomes a Monday/Wednesday/Friday habit at 19:00. The parser is tested against 120+ phrases.
- **Goals with icons.** One goal for the year (45 curated icons, suggested from the title), progress from the habits and tasks tied to it.
- **Stats.** The year as a sky of lit days, completion by month, by weekday and by habit, plus current and best streaks.
- **Reminders that work.** Web push with quiet hours, installable PWA, an offline queue, and a private `.ics` feed for Google or Apple Calendar.
- **Friends.** Share a habit, see a feed, give kudos. Everything is private unless you choose otherwise, and blocking hides you both ways.
- **AI-native.** One operation table generates the REST API, the MCP server and the OpenAPI spec. Access is by OAuth 2.1 (dynamic client registration) or personal tokens, with scopes, rate limits and idempotency keys.
- **Payments, wired but off.** Mercado Pago and Polar checkouts. Purchases are only credited from signature-verified webhooks, idempotently.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    B[Browser / PWA]
    AI[AI assistant<br/>Claude, ChatGPT…]
    Cal[Calendar apps]
  end
  subgraph Vercel["Next.js 16 on Vercel"]
    P[proxy.ts<br/>CSP nonce, session, launch gate]
    RSC[Server components<br/>+ server actions]
    API["/api/v1 REST · /mcp<br/>generated from lib/api/operations.ts"]
    WH[Webhooks<br/>Mercado Pago, Polar]
    JOB[Per-minute job<br/>reminders + social pushes]
  end
  subgraph Supabase
    PG[(Postgres<br/>RLS on every table)]
    FN[Domain functions<br/>create_item, update_item, set_entry, undo…]
    AUTH[Auth + OAuth 2.1 server]
  end
  CORE["@gp/core<br/>recurrence, quick add, streaks, reminders<br/>(framework-free, unit-tested)"]

  B --> P --> RSC --> FN --> PG
  AI -->|OAuth / token| API --> FN
  Cal -->|.ics feed| RSC
  WH -->|record_purchase| PG
  JOB --> PG
  RSC -.-> CORE
  API -.-> CORE
  RSC --> AUTH
```

## Decisions worth explaining

- **Store series, never occurrences.** v1 pre-generated one row per day per habit and silently stopped at PostgREST's 1000-row cap. v2 stores one row per series (local `dtstart` + `tzid` + `rrule`) and expands occurrences on demand in `@gp/core`. Exceptions and check-offs are keyed by the occurrence's *original* local date, so moving a single Tuesday never loses its history.
- **Wall-clock recurrence.** Series expand in local time and then get a zone attached, so a 9:00 habit stays at 9:00 across DST, and a time skipped by DST moves forward instead of disappearing. The e2e suite runs in Buenos Aires, Madrid and Auckland.
- **Writes go through Postgres functions.** `create_item`, `update_item(scope)`, `set_entry` and the rest validate input, enforce ownership and record an action for `undo()`. The web app, the REST API and MCP all call the same functions, so there is a single source of business rules and RLS still applies.
- **One operation table, three APIs.** Each capability is declared once (Zod schema + handler). REST routes, MCP tools and the OpenAPI document are generated from it, so they cannot drift apart.
- **Don't trust the payment notification.** Webhooks are HMAC-verified, and for Mercado Pago the payment state is re-fetched from their API. `record_purchase` is idempotent and monotonic (pending → paid → refunded), so a replayed or out-of-order webhook can never undo a refund.
- **Server-first UI.** Server components by default; `"use client"` only where there is real interactivity. The quick-add parser (chrono) loads on demand, keeping it out of the main bundle.

## Quality

| | |
|---|---|
| Unit tests (Vitest) | 263 in `@gp/core` and 158 in the web app |
| Database tests (pgTAP) | 289 assertions: RLS, every visibility case, undo, payments |
| End-to-end (Playwright) | Desktop, iPhone and Pixel, in 3 time zones, with axe accessibility checks |
| Lighthouse (mobile, local production build) | 99–100 performance on app screens; 100 accessibility, best practices and SEO everywhere |
| Landing vs v1 | LCP 26.5 s → 3.2 s on simulated slow 4G; page weight 5 MB → 0.4 MB |

CI runs typecheck, lint, unit tests, build, migrations + pgTAP, e2e and a secret scan on every PR. Details are in [`docs/perf`](docs/perf). Screenshots and the GIF are regenerated from the seed with `apps/web/scripts/screenshots.mjs` and `demo-gif.mjs`.

## Stack

Next.js 16 (App Router, React 19, React Compiler) · TypeScript (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) · Tailwind 4 · Motion · next-intl · Supabase (Postgres, Auth, OAuth server, pg_cron) · Zod 4 · Serwist (PWA) · web-push · Sentry · Turborepo + pnpm · Vitest, pgTAP, Playwright + axe

## Run it locally

You need Node ≥ 22, pnpm and Docker.

```bash
pnpm install
pnpm db:start            # local Supabase on ports 546xx, with seed users
cp apps/web/.env.example apps/web/.env.local   # then paste the keys `pnpm db:start` prints
LAUNCH_MODE=live pnpm dev
```

Open http://localhost:3000 and sign in as `gino@dev.local` / `password123`. Sign-up emails land in Mailpit at http://127.0.0.1:54624.

```bash
pnpm check               # typecheck + lint + unit tests + build
pnpm db:test             # pgTAP
pnpm e2e                 # Playwright against a production build
```

## Repository

```
apps/web/        Next.js app: routes, components, API/MCP, e2e
packages/core/   Domain logic with no framework: recurrence, quick add, streaks, reminders
packages/db/     Generated database types
supabase/        Migrations, pgTAP tests, seed, email templates
docs/            Rewrite plan (PLAN-v2.md), performance numbers
```

v1 is frozen at tag [`v1.0`](https://github.com/Pyrux-Labs/Goal_Planner/tree/v1.0). [`docs/PLAN-v2.md`](docs/PLAN-v2.md) records how and why it was rewritten.
