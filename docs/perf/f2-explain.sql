-- F2 · Range query under load. Run against local Supabase:
--   docker exec -i supabase_db_goal-planner psql -U postgres < docs/perf/f2-explain.sql
-- Everything happens inside a transaction that is rolled back.
begin;

-- Bulk load without the audit trail (rolled back anyway).
alter table public.items disable trigger items_audit;
alter table public.entries disable trigger entries_audit;

-- 20 users × 2 years: ~1500 one-off events, 30 daily/weekly habits each and
-- a daily entry per habit → ~30k items and ~440k entries in total.
insert into auth.users (id, email)
select ('00000000-0000-7000-8000-' || lpad(u::text, 12, '0'))::uuid, 'load' || u || '@test.local'
from generate_series(1, 20) u;

insert into public.items (user_id, kind, title, all_day, dtstart, tzid, duration_minutes)
select ('00000000-0000-7000-8000-' || lpad(u::text, 12, '0'))::uuid, 'event', 'Event ' || n, false,
       timestamp '2025-01-01 08:00' + (n * interval '11 hours 41 minutes'), 'America/Argentina/Buenos_Aires', 60
from generate_series(1, 20) u, generate_series(1, 1500) n;

insert into public.items (user_id, kind, title, dtstart, tzid, rrule)
select ('00000000-0000-7000-8000-' || lpad(u::text, 12, '0'))::uuid, 'habit', 'Habit ' || h,
       date '2025-01-01', 'America/Argentina/Buenos_Aires',
       case when h % 3 = 0 then 'FREQ=WEEKLY;BYDAY=MO,WE,FR' else 'FREQ=DAILY' end
from generate_series(1, 20) u, generate_series(1, 30) h;

insert into public.entries (item_id, user_id, occurrence_date, status)
select i.id, i.user_id, d::date, 'done'
from public.items i, generate_series(date '2025-01-01', date '2026-12-31', interval '1 day') d
where i.kind = 'habit' and i.title like 'Habit %';

analyze public.items;
analyze public.entries;
analyze public.item_exceptions;

select count(*) as items from public.items;
select count(*) as entries from public.entries;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-7000-8000-000000000007", "role": "authenticated"}';

-- 1) series overlapping one month (what the calendar asks for)
explain (analyze, buffers, costs off)
select i.*
from public.items i
where i.deleted_at is null
  and i.user_id = (select auth.uid())
  and i.span && daterange('2026-03-01', '2026-03-31', '[]');

-- 2) entries for the same month
explain (analyze, buffers, costs off)
select e.item_id, e.occurrence_date, e.status, e.value
from public.entries e
where e.user_id = (select auth.uid())
  and e.occurrence_date between '2026-03-01' and '2026-03-31';

-- 3) the whole RPC as the web calls it
explain (analyze, buffers, costs off)
select * from public.items_in_range('2026-03-01', '2026-03-31');

-- 4) what items_in_range runs inside (definer: no RLS filter, explicit uid)
reset role;
explain (analyze, buffers, costs off)
select i.*
from public.items i
where i.deleted_at is null
  and i.user_id = (select auth.uid())
  and i.span && daterange('2026-03-01', '2026-03-31', '[]');

rollback;
