-- RLS with two users: each one sees and writes only their own rows, the
-- other user's ids are useless, and anon sees nothing at all.
begin;
select plan(23);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@test.local');

-- Fixture rows owned by Ana (written as postgres, bypassing RLS).
insert into public.goals (id, user_id, title, start_date, end_date) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Ana goal', '2026-01-01', '2026-12-31');
insert into public.items (id, user_id, goal_id, kind, title, dtstart, tzid, rrule) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a',
   '10000000-0000-0000-0000-00000000000a', 'habit', 'Ana gym', '2026-01-05', 'America/Argentina/Buenos_Aires', 'FREQ=WEEKLY;BYDAY=MO,WE,FR');
insert into public.item_exceptions (item_id, user_id, occurrence_date, cancelled) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '2026-01-07', true);
insert into public.entries (item_id, user_id, occurrence_date, status) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '2026-01-05', 'done');
insert into public.reminders (item_id, user_id, offset_minutes) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 30);
insert into public.notifications (user_id, type) values ('00000000-0000-0000-0000-00000000000a', 'test');
insert into public.push_subscriptions (user_id, kind, endpoint) values ('00000000-0000-0000-0000-00000000000a', 'webpush', 'https://push.test/ana');
insert into public.personal_tokens (user_id, name, token_hash, prefix) values ('00000000-0000-0000-0000-00000000000a', 'cli', 'hash-ana', 'gp_ana');
insert into public.purchases (user_id, provider, provider_ref, product, status) values ('00000000-0000-0000-0000-00000000000a', 'polar', 'ref-1', 'annual_stats', 'paid');

-- ----------------------------------------------------------------- as Beto
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';

select is((select count(*)::int from public.profiles), 1, 'Beto sees only his own profile');
select is((select count(*)::int from public.goals), 0, 'Beto cannot see Ana''s goals');
select is((select count(*)::int from public.items), 0, 'Beto cannot see Ana''s items');
select is((select count(*)::int from public.item_exceptions), 0, 'Beto cannot see Ana''s exceptions');
select is((select count(*)::int from public.entries), 0, 'Beto cannot see Ana''s entries');
select is((select count(*)::int from public.reminders), 0, 'Beto cannot see Ana''s reminders');
select is((select count(*)::int from public.notifications), 0, 'Beto cannot see Ana''s notifications');
select is((select count(*)::int from public.push_subscriptions), 0, 'Beto cannot see Ana''s push subscriptions');
select is((select count(*)::int from public.personal_tokens), 0, 'Beto cannot see Ana''s tokens');
select is((select count(*)::int from public.purchases), 0, 'Beto cannot see Ana''s purchases');
select is((select count(*)::int from public.audit_log), 0, 'Beto cannot see Ana''s audit log');

update public.items set title = 'hacked' where id = '20000000-0000-0000-0000-00000000000a';
delete from public.goals where id = '10000000-0000-0000-0000-00000000000a';

select throws_ok(
  $$ insert into public.items (kind, title, dtstart, tzid, goal_id)
     values ('task', 'x', '2026-02-01', 'UTC', '10000000-0000-0000-0000-00000000000a') $$,
  '42501', null,
  'Beto cannot attach an item to Ana''s goal (v1 SECURITY DEFINER bug)'
);
select throws_ok(
  $$ insert into public.entries (item_id, occurrence_date, status)
     values ('20000000-0000-0000-0000-00000000000a', '2026-01-09', 'done') $$,
  '42501', null,
  'Beto cannot log entries on Ana''s item'
);
select throws_ok(
  $$ insert into public.items (user_id, kind, title, dtstart, tzid)
     values ('00000000-0000-0000-0000-00000000000a', 'task', 'x', '2026-02-01', 'UTC') $$,
  '42501', null,
  'Beto cannot create rows in Ana''s name'
);
select throws_ok(
  $$ select public.complete_item('20000000-0000-0000-0000-00000000000a', '2026-01-09', true) $$,
  'P0002', 'item_not_found',
  'domain functions do not see Ana''s item either'
);
select throws_ok(
  $$ select token_hash from public.personal_tokens $$,
  '42501', null,
  'token hashes are never readable from a session'
);

select is(
  (select count(*)::int from public.items_in_range('2026-01-01', '2026-12-31')), 0,
  'items_in_range (security definer) still hides Ana''s items from Beto'
);

reset role;
insert into public.item_members (item_id, user_id) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select is(
  (select array_agg(title) from public.items_in_range('2026-01-01', '2026-12-31')), array['Ana gym'],
  'a member of a shared item sees it in items_in_range'
);
reset role;
delete from public.item_members;

select is(
  (select title from public.items where id = '20000000-0000-0000-0000-00000000000a'),
  'Ana gym',
  'Beto''s update touched nothing'
);
select is(
  (select count(*)::int from public.goals where id = '10000000-0000-0000-0000-00000000000a'),
  1,
  'Beto''s delete touched nothing'
);

-- ------------------------------------------------------------------- anon
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$ select * from public.items $$, '42501', null, 'anon cannot read items');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select public.items_in_range('2026-01-01', '2026-12-31') $$, '42501', null, 'anon cannot call domain functions');
reset role;

select * from finish();
rollback;
