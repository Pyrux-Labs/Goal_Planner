# F2 · Range query with 2 years of data

Script: [`f2-explain.sql`](./f2-explain.sql) (runs in a rolled-back transaction on local Supabase, Postgres 17.12).

Dataset: 20 users × 2 years → **30,605 items** (1,500 one-off events + 30 recurring habits per user) and **438,020 entries**. Query: one user, March 2026 (the calendar month view).

| Query | Plan | Time |
|---|---|---|
| `items` overlapping the month, through RLS (invoker) | Bitmap index scan on `items_user_span_idx`, **only `user_id` as index condition**; `span &&` filtered afterwards (1,437 rows removed) | 1.1–4.0 ms |
| Same query inside `items_in_range` (security definer, explicit `auth.uid()`) | Bitmap index scan with `user_id` **and** `span &&` as index conditions, 0 rows removed | **0.11 ms** |
| `items_in_range('2026-03-01','2026-03-31')` end to end (3 branches: own, moved-in exceptions, shared) | Function scan, 93 rows | 1.4 ms |
| `entries` of the month | Index scan on `entries_user_date_idx` (user + date range) | 0.4 ms |

Why the definer: under RLS the planner may only push *leakproof* operators below the policy filter, and the range overlap operator (`&&`) is not leakproof, so the GiST index could only be used for `user_id`. `items_in_range` filters by `auth.uid()` in every branch (owner, or member via `item_members`) and is covered by pgTAP (`020_rls.test.sql`).

v1 comparison (`docs/perf/v1-baseline.md`): v1 pre-generated one row per day and capped at 1,000 rows silently; v2 stores the series (93 rows for the month here) and expands occurrences in `@gp/core`.
