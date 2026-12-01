# Handoff — Goal Planner v2

_Last updated: 2026-12-01 (F2 done)._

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
- **F2** (branch `v2/f2-db-domain`): schema + RLS + domain functions + audit/undo, `packages/db`, `packages/core` recurrence/streaks/schemas, 39 Vitest + 63 pgTAP, EXPLAIN in `docs/perf/f2-range-query.md`. See PLAN "Estado".

## Half-done
- **F2 PR not opened**: `gh` token is invalid (HTTP 401), so no PR, no GitHub CI run and no merge yet. Branch `v2/f2-db-domain` is pushed and everything is green locally (`pnpm check`, `pnpm knip`, `pnpm db:test` 63/63, types diff clean).
  - Next: `gh auth login`, then `gh pr create --base main --head v2/f2-db-domain --title "F2: database schema, RLS, domain functions and recurrence engine"` (body: summary in the commit + `docs/perf/f2-range-query.md`), wait for the 4 checks, squash-merge, `git push origin main:staging`.
- Staging DB (`fzyswfbbdblgkktugpea`) **already has the 6 F2 migrations** (pushed with `supabase db push --remote=<pooler url aws-0-sa-east-1:5432>`; the CLI has no access token, so `link` does not work). If the PR changes a migration, reset staging before pushing again.

## Not done from the F1 checklist
- TS 7 `tsc7` fast-typecheck alias: not attempted.
- Sentry source maps: waiting for Gino's DSN and auth token.

## Next step: F3 (auth, profile, account, legal), see docs/PLAN-v2.md
1. `@supabase/ssr` server client in `apps/web/lib/supabase/` (cookies only) + global `onAuthStateChange` re-login modal.
2. Email + password with OTP. Resend creds missing → local Mailpit (54624) and staging default SMTP until Gino sends them.
3. Google OAuth behind a flag until the client id exists. Apple behind a flag (needs Apple Developer).
4. Onboarding (username, timezone, week start) writing `profiles`; avatar in Storage with RLS (pgTAP).
5. Settings: theme, language, quiet hours, privacy, export (JSON + .ics), delete account (function that also purges Storage and `audit_log`).
6. Privacy policy + terms ES/EN. e2e: signup, login, expired session, delete.

## Resume
```bash
cd ~/Proyectos/Goal_Planner && git checkout main && git pull && git checkout -b v2/f3-auth
pnpm install
pnpm db:start && pnpm db:reset   # local Supabase + seed on ports 546xx (tanda uses 543xx/544xx)
pnpm check && pnpm db:test
# WebKit e2e only runs in CI; locally:
cd apps/web && pnpm e2e --project desktop-ar --project pixel-auckland
```

## Waiting on Gino
- `gh auth login` (token expired): blocks every PR/merge from F2 on.
- Credentials:
  - Google OAuth client.
  - Resend.
  - Sentry DSN and auth token.
  - Mercado Pago / Polar sandbox.
- Before the F11 cutover: pause `tanda` (or go Pro) to create the prod Supabase project.
