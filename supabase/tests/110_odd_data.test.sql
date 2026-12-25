-- Repeat rules, time zones and dates the calendar code can't work out never get stored:
-- one of them stopped the reminders of everybody.
begin;
select plan(18);

select is(
  (select array_agg(r) from unnest(array[
    'FREQ=DAILY', 'FREQ=DAILY;INTERVAL=2;COUNT=10', 'FREQ=WEEKLY;BYDAY=MO,WE,FR', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU;COUNT=999',
    'FREQ=WEEKLY;BYDAY=MO;UNTIL=20260302', 'FREQ=DAILY;UNTIL=20260202T025959Z', 'FREQ=MONTHLY;BYMONTHDAY=15',
    'FREQ=MONTHLY;BYMONTHDAY=-1,15', 'FREQ=MONTHLY;BYDAY=1MO,-1FR,+2TU', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1',
    'FREQ=YEARLY;BYMONTH=1,12;BYMONTHDAY=25', 'FREQ=YEARLY;BYYEARDAY=1,-1,200', 'FREQ=YEARLY;BYWEEKNO=20;BYDAY=MO;WKST=SU'
  ]) r where private.is_valid_rrule(r) is not true),
  null, 'the rules people use are accepted'
);
select is(
  (select array_agg(r) from unnest(array[
    '', 'DAILY', 'FREQ=HOURLY', 'FREQ=SECONDLY', 'freq=daily', 'FREQ=DAILY;', 'FREQ=DAILY ', E'FREQ=DAILY\n', 'RRULE:FREQ=DAILY',
    'FREQ=DAILY;INTERVAL=0', 'FREQ=DAILY;INTERVAL=-1', 'FREQ=DAILY;INTERVAL=abc', 'FREQ=DAILY;INTERVAL=10000', 'FREQ=DAILY;INTERVAL=',
    'FREQ=DAILY;COUNT=0', 'FREQ=DAILY;COUNT=10000', 'FREQ=WEEKLY;BYDAY=XX', 'FREQ=WEEKLY;BYDAY=MO,', 'FREQ=WEEKLY;BYDAY=0MO',
    'FREQ=DAILY;UNTIL=abc', 'FREQ=DAILY;UNTIL=20261301', 'FREQ=DAILY;UNTIL=20260100', 'FREQ=DAILY;UNTIL=20260101T250000Z',
    'FREQ=DAILY;UNTIL=20260101T100000', 'FREQ=DAILY;FREQ=SECONDLY', 'FREQ=DAILY;FREQ=DAILY', 'FREQ=DAILY;COUNT=2;INTERVAL=1;COUNT=3',
    'FREQ=DAILY;BYHOUR=1,2', 'FREQ=DAILY;BYMINUTE=0', 'FREQ=DAILY;BYSECOND=0', 'FREQ=WEEKLY;BYDAY=MO;X-EVIL=1;DROP',
    'FREQ=MONTHLY;BYMONTHDAY=0', 'FREQ=YEARLY;BYMONTH=-1', 'FREQ=WEEKLY;WKST=MO,TU',
    'FREQ=WEEKLY;BYDAY=' || repeat('MO,', 200) || 'MO'
  ]) r where private.is_valid_rrule(r) is not false),
  null, 'the ones that can''t be worked out, or cost too much, are not'
);

select is(
  (select array_agg(name) from pg_timezone_names
    where name !~ '^(posix|right)/' and name not in ('Factory', 'localtime', 'posixrules') and not private.is_valid_tz(name)),
  null, 'every time zone of the IANA list is accepted'
);
select ok(private.is_valid_tz('america/argentina/BUENOS_AIRES'), 'whatever its case');
select is(
  (select array_agg(z) from unnest(array[
    '', 'Factory', 'ART', 'PST', 'ABC5', 'UTC+3', 'GMT+3', 'FOO-5', '<x>5', 'America/Foo5', 'America/Nowhere', 'Etc/GMT+13', 'Etc/GMT-15',
    'Etc/GMT+20', 'posix/Europe/Madrid', 'right/Europe/Madrid', 'Europe/Madrid ', '-03:00', '+03', 'Europe/Madrid/x/y', '../etc/passwd'
  ]) z where private.is_valid_tz(z)),
  null, 'what only Postgres understands is not'
);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'odd@test.dev', '{"timezone": "ABC5"}');
select is(
  (select timezone from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'America/Argentina/Buenos_Aires', 'signing up from a browser with an odd zone still works'
);

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

create temp table made as
  select (public.create_item(
    '{"kind": "task", "title": "x", "all_day": false, "dtstart": "2026-01-05T10:00:00", "tzid": "UTC", "rrule": "FREQ=DAILY"}'
  ) #>> '{item,id}')::uuid as id;

select throws_ok(
  $$ select public.create_item('{"kind": "task", "title": "x", "all_day": false, "dtstart": "2026-01-05T10:00:00", "tzid": "UTC", "rrule": "FREQ=DAILY;INTERVAL=0"}') $$,
  '23514', null, 'creating with a broken rule is refused'
);
select throws_ok(
  $$ select public.update_item((select id from made), '{"rrule": "FREQ=DAILY;BYHOUR=1"}') $$,
  '23514', null, 'and changing to one'
);
select throws_ok(
  $$ update public.items set rrule = 'FREQ=DAILY;INTERVAL=0' where id = (select id from made) $$,
  '23514', null, 'also without the functions'
);
select throws_ok(
  $$ update public.items set rrule = 'FREQ=DAILY;UNTIL=20260231' where id = (select id from made) $$,
  '22008', null, 'an end on a day that doesn''t exist'
);
select throws_ok(
  $$ update public.items set tzid = 'ART' where id = (select id from made) $$,
  '23514', null, 'an item in an abbreviated zone'
);
select throws_ok(
  $$ update public.profiles set timezone = 'posix/Europe/Madrid' where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'a person in one'
);
select throws_ok(
  $$ update public.items set dtstart = 'infinity' where id = (select id from made) $$,
  '23514', null, 'an item that never starts'
);
select throws_ok(
  $$ update public.items set dtstart = '0044-03-15 BC' where id = (select id from made) $$,
  '23514', null, 'or that started before the calendar'
);
select throws_ok(
  $$ insert into public.item_exceptions (item_id, user_id, occurrence_date, cancelled)
     select id, '00000000-0000-0000-0000-0000000000a1', 'infinity', true from made $$,
  '23514', null, 'a change to a day that never comes'
);
select throws_ok(
  $$ insert into public.item_exceptions (item_id, user_id, occurrence_date, dtstart)
     select id, '00000000-0000-0000-0000-0000000000a1', '2026-01-06', '10000-01-01' from made $$,
  '23514', null, 'or that moves it there'
);
select lives_ok(
  $$ insert into public.item_exceptions (item_id, user_id, occurrence_date, title)
     select id, '00000000-0000-0000-0000-0000000000a1', '2026-01-06', 'y' from made $$,
  'a change without a new time is fine'
);
select lives_ok(
  $$ select public.update_item((select id from made), '{"title": "z"}', 'following', '2026-01-08') $$,
  'and splitting writes a rule that is accepted'
);

select * from finish();
rollback;
