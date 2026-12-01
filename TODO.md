# Handoff — Goal Planner v2

_Last updated: 2026-12-01 (session closed by usage protocol)._

## Done
- **F0**:
  - v1 frozen.
  - v1 Supabase project deleted.
  - Staging Supabase (`fzyswfbbdblgkktugpea`) created.
  - Prod shows the coming-soon page.
  - Mockups approved.
- **F1** merged to `main` (PR #33, squash 4090eb2) and pushed to `staging`:
  - pnpm + turbo monorepo.
  - CI jobs: quality, database (pgTAP), e2e (Chromium + WebKit), gitleaks.
  - Dependabot and knip.
  - CSP with nonce.
  - Sentry (no DSN yet).
  - next-intl and themes.
- Vercel config:
  - root dir `apps/web`.
  - `LAUNCH_MODE` is `soon` in prod and `live` in preview/dev.
- Branch protection on `main`: 4 required checks, linear history.

## Half-done
Nothing. This branch (`v2/f2-db-domain`, local only, not pushed) only has this handoff and the PLAN status update.

## Not done from the F1 checklist
- TS 7 `tsc7` fast-typecheck alias: not attempted.
- Sentry source maps: waiting for Gino's DSN and auth token.

## Next step: F2 (database + domain engine), see docs/PLAN-v2.md
1. Write `supabase/migrations/<ts>_schema.sql`:
   - tables: profiles, goals, items, item_exceptions, entries, reminders, social, AI, payments, app_config.
   - per-table setup: uuid v7, RLS, explicit grants, FK indexes.
2. Domain functions (create/update/move with scope, delete, complete, log_value, undo) plus the audit trigger.
3. `packages/db` with types from `pnpm db:types`. CI already diffs them.
4. `packages/core`:
   - rrule-temporal expansion and exceptions.
   - streaks.
   - Vitest cases: AR midnight, Madrid/NY DST, Auckland, Feb 29, year change, weekly COUNT=9.
5. pgTAP: RLS with 2 users, atomic delete, idempotent upsert, anon sees nothing.
6. EXPLAIN of the range query with 2 years of data, attached to the PR.

## Resume
```bash
cd ~/Proyectos/Goal_Planner && git checkout v2/f2-db-domain
pnpm install
pnpm db:start              # local Supabase on ports 546xx (tanda uses 543xx/544xx)
pnpm check && pnpm db:test
# WebKit e2e only runs in CI; locally:
cd apps/web && pnpm e2e --project desktop-ar --project pixel-auckland
```

## Waiting on Gino
- Credentials:
  - Google OAuth client.
  - Resend.
  - Sentry DSN and auth token.
  - Mercado Pago / Polar sandbox.
- Before the F11 cutover: pause `tanda` (or go Pro) to create the prod Supabase project.
