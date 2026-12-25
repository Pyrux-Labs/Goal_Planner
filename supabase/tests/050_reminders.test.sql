-- F7: reminder job helpers, invalidation, cron schedule and calendar feeds.
begin;
select plan(21);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@test.local');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';

-- Timed event: create_item adds the default 60-minute reminder.
select public.create_item('{"kind": "event", "title": "Turno", "all_day": false, "dtstart": "2030-05-10T10:00", "tzid": "UTC", "duration_minutes": 30}');

select throws_ok($$ select * from public.reminders_to_schedule() $$, '42501', null, 'users cannot list everyone''s reminders');
select throws_ok($$ select * from public.claim_reminder_jobs() $$, '42501', null, 'users cannot claim jobs');

insert into public.calendar_feeds (token_hash) values (repeat('a', 64));
select is((select count(*)::int from public.calendar_feeds), 1, 'a user creates their own feed');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.calendar_feeds), 0, 'feeds are private');
select throws_ok(
  $$ insert into public.calendar_feeds (user_id, token_hash) values ('00000000-0000-0000-0000-00000000000a', repeat('b', 64)) $$,
  '42501', null, 'nobody writes someone else''s feed'
);

reset role;
set local role service_role;

select is(
  (select count(*)::int from public.reminders_to_schedule() where user_id = '00000000-0000-0000-0000-00000000000a'), 1,
  'the new reminder waits to be scheduled'
);
insert into public.reminder_jobs (reminder_id, user_id, occurrence_date, fire_at)
select id, user_id, '2030-05-10', now() - interval '1 minute' from public.reminders where user_id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*)::int from public.reminders_to_schedule() where user_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'a scheduled reminder is not listed again'
);

select results_eq(
  $$ select title, done from public.claim_reminder_jobs() where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  $$ values ('Turno'::text, false) $$,
  'due jobs are claimed with their title'
);
select is(
  (select count(*)::int from public.claim_reminder_jobs() where user_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'a claimed job is locked against a second run'
);

reset role;
update public.items set dtstart = '2030-05-11T10:00' where user_id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.reminder_jobs where user_id = '00000000-0000-0000-0000-00000000000a'), 0, 'moving the item drops its job');

select is((select count(*)::int from cron.job where jobname = 'reminders' and schedule = '* * * * *'), 1, 'pg_cron runs the job every minute');

-- ------------------------------------------------- an item two people are in
insert into public.items (id, user_id, kind, title, all_day, dtstart, tzid, rrule, visibility)
values ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000a', 'habit', 'Juntos', false,
  '2030-06-01T10:00', 'UTC', 'FREQ=DAILY', 'members');
insert into public.item_members (item_id, user_id) values
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000b')
on conflict do nothing;
insert into public.reminders (id, item_id, user_id, offset_minutes) values
  ('00000000-0000-0000-0000-0000000000ea', '00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000a', 10),
  ('00000000-0000-0000-0000-0000000000eb', '00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000b', 10);
insert into public.reminder_jobs (reminder_id, user_id, occurrence_date, fire_at)
select id, user_id, '2030-06-02', now() - interval '1 minute' from public.reminders
where item_id = '00000000-0000-0000-0000-000000000e01';
insert into public.entries (item_id, user_id, occurrence_date, status)
values ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000b', '2030-06-02', 'done');
select results_eq(
  $$ select user_id, done from public.claim_reminder_jobs() where title = 'Juntos' order by user_id $$,
  $$ values ('00000000-0000-0000-0000-00000000000a'::uuid, false), ('00000000-0000-0000-0000-00000000000b'::uuid, true) $$,
  'who did it is not reminded, and the other person still is'
);

-- --------------------------------------------- the settings it was worked out with
update public.reminder_jobs set fire_at = now() + interval '1 day', locked_until = null
where user_id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set locale = 'en' where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*)::int from public.reminder_jobs where user_id = '00000000-0000-0000-0000-00000000000a'), 1,
  'changing something else in the profile keeps what is scheduled'
);
update public.profiles set quiet_start = '21:00' where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*)::int from public.reminder_jobs where user_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'new quiet hours: it is worked out again'
);
select is(
  (select count(*)::int from public.reminder_jobs where user_id = '00000000-0000-0000-0000-00000000000b'), 1,
  'only that person''s'
);
update public.profiles set timezone = 'Asia/Tokyo' where id = '00000000-0000-0000-0000-00000000000b';
select is(
  (select count(*)::int from public.reminder_jobs where user_id = '00000000-0000-0000-0000-00000000000b'), 1,
  'what is already due still goes out'
);

-- ------------------------------------------------- nothing ahead: set aside
insert into public.reminder_jobs (reminder_id, user_id, occurrence_date, fire_at)
values ('00000000-0000-0000-0000-0000000000ea', '00000000-0000-0000-0000-00000000000a', current_date, 'infinity');
set local role service_role;
select is(
  (select count(*)::int from public.reminders_to_schedule() where reminder_id = '00000000-0000-0000-0000-0000000000ea'), 0,
  'a reminder set aside leaves its place to the ones that wait'
);
select is(
  (select count(*)::int from public.claim_reminder_jobs() where reminder_id = '00000000-0000-0000-0000-0000000000ea'), 0,
  'and is never sent'
);
reset role;
update public.items set rrule = 'FREQ=WEEKLY' where id = '00000000-0000-0000-0000-000000000e01';
select is(
  (select count(*)::int from public.reminder_jobs where reminder_id = '00000000-0000-0000-0000-0000000000ea'), 0,
  'until its item changes'
);

select results_eq(
  $$ select jobname::text, schedule::text from cron.job where jobname in ('history-cleanup', 'reminders-cleanup') order by 1 $$,
  $$ values ('history-cleanup', '29 3 * * *'), ('reminders-cleanup', '31 3 * * *') $$,
  'the history and the reminders set aside are cleaned every night'
);

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not has_table_privilege('service_role', c.oid, 'select')),
  0, 'service_role can read every public table (server jobs and token routes need it)'
);

select * from finish();
rollback;
