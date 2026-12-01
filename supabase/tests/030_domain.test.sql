-- Domain functions: defaults, idempotent entries, scoped edits/deletes,
-- atomic goal deletion, undo, range query.
begin;
select plan(30);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'ana@test.local');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';

-- ------------------------------------------------------------ create_item
select public.create_item('{"kind": "event", "title": "Dentista", "all_day": false, "dtstart": "2026-03-12T10:00:00", "duration_minutes": 45}');
select results_eq(
  $$ select tzid, series_end, (select array_agg(offset_minutes) from public.reminders r where r.item_id = i.id)
     from public.items i where title = 'Dentista' $$,
  $$ values ('America/Argentina/Buenos_Aires'::text, '2026-03-12'::date, array[60]) $$,
  'timed item: profile timezone, series_end derived, default reminder 1h before'
);

select public.create_item('{"kind": "habit", "title": "Gym", "dtstart": "2026-01-05", "rrule": "FREQ=WEEKLY;BYDAY=MO,WE,FR"}');
select results_eq(
  $$ select series_end, (select count(*)::int from public.reminders r where r.item_id = i.id)
     from public.items i where title = 'Gym' $$,
  $$ values (null::date, 0) $$,
  'open-ended all-day habit: no series_end, no default reminder'
);

select public.create_item('{"kind": "event", "title": "Recital", "all_day": false, "dtstart": "2026-11-20T22:00:00", "duration_minutes": 180}');
select is((select series_end from public.items where title = 'Recital'), '2026-11-21'::date, 'series_end covers events that cross midnight');

select public.create_item('{"kind": "task", "title": "Curso", "dtstart": "2026-02-02", "rrule": "FREQ=WEEKLY;UNTIL=20260302"}');
select is((select series_end from public.items where title = 'Curso'), '2026-03-02'::date, 'series_end derived from UNTIL');

select public.create_item('{"kind": "task", "title": "Inyección", "all_day": false, "dtstart": "2026-01-05T09:00:00", "rrule": "FREQ=WEEKLY;COUNT=9", "series_end": "2026-03-02"}');
select is((select series_end from public.items where title = 'Inyección'), '2026-03-02'::date, 'COUNT series keeps the caller-computed series_end');

select throws_ok(
  $$ select public.create_item('{"kind": "task", "title": "x", "dtstart": "2026-01-01", "user_id": "00000000-0000-0000-0000-00000000000b"}') $$,
  '22023', 'invalid_field', 'unknown or protected fields are rejected'
);
select throws_ok(
  $$ select public.create_item('{"kind": "task", "title": "x", "dtstart": "2026-01-01", "rrule": "FREQ=WEEKLY;BYDAY=MO;X-EVIL=1;DROP TABLE"}') $$,
  '23514', null, 'malformed rrule is rejected'
);
select throws_ok(
  $$ select public.create_item('{"kind": "task", "title": "x", "dtstart": "2026-01-01", "measure": "value"}') $$,
  '23514', null, 'value measure only for habits'
);

-- ------------------------------------------------- entries are idempotent
select public.complete_item((select id from public.items where title = 'Gym'), '2026-01-05', true);
select public.complete_item((select id from public.items where title = 'Gym'), '2026-01-05', true);
select results_eq(
  $$ select count(*)::int, min(status) from public.entries $$,
  $$ values (1, 'done'::text) $$,
  'completing twice leaves one done entry (upsert, not toggle)'
);
select public.complete_item((select id from public.items where title = 'Gym'), '2026-01-05', false);
select public.complete_item((select id from public.items where title = 'Gym'), '2026-01-05', false);
select is((select status from public.entries), 'undone', 'uncompleting twice stays undone');

select throws_ok(
  $$ select public.complete_item((select id from public.items where title = 'Gym'), '2025-12-31', true) $$,
  '22023', 'occurrence_out_of_range', 'cannot complete before the series starts'
);

select public.create_item('{"kind": "habit", "title": "Peso", "dtstart": "2026-01-01", "rrule": "FREQ=DAILY", "measure": "value", "unit": "kg", "daily_target": 85, "target_op": "lte"}');
select public.log_value((select id from public.items where title = 'Peso'), '2026-01-10', 91.4);
select public.log_value((select id from public.items where title = 'Peso'), '2026-01-10', 91.2);
select results_eq(
  $$ select status, value from public.entries e join public.items i on i.id = e.item_id where i.title = 'Peso' $$,
  $$ values ('done'::text, 91.2::numeric) $$,
  'log_value overwrites the value of the same occurrence'
);

-- --------------------------------------------------------- scoped deletes
select public.delete_item((select id from public.items where title = 'Gym'), 'this', '2026-01-07');
select is(
  (select cancelled from public.item_exceptions where occurrence_date = '2026-01-07'),
  true, 'delete this occurrence = cancelled exception'
);
select throws_ok(
  $$ select public.complete_item((select id from public.items where title = 'Gym'), '2026-01-07', true) $$,
  '22023', 'occurrence_cancelled', 'cannot complete a cancelled occurrence'
);

select public.complete_item((select id from public.items where title = 'Gym'), '2026-02-02', true);
select public.delete_item((select id from public.items where title = 'Gym'), 'following', '2026-02-01');
select results_eq(
  $$ select rrule, series_end from public.items where title = 'Gym' $$,
  $$ values ('FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20260131'::text, '2026-01-31'::date) $$,
  'delete following ends the series the day before'
);
select is(
  (select count(*)::int from public.entries e join public.items i on i.id = e.item_id
   where i.title = 'Gym' and e.occurrence_date >= '2026-02-01'),
  0, 'future entries of the truncated part are gone, past ones stay'
);
select is(
  (select count(*)::int from public.entries e join public.items i on i.id = e.item_id where i.title = 'Gym'),
  1, 'past entries survive delete following'
);

-- ------------------------------------------------------ update following
select public.update_item(
  (select id from public.items where title = 'Inyección'),
  '{"title": "Inyección (nueva dosis)", "rrule": "FREQ=WEEKLY;COUNT=5", "series_end": "2026-03-02"}',
  'following', '2026-02-02'
);
select results_eq(
  $$ select title, rrule, series_end, split_from is not null from public.items
     where title like 'Inyección%' order by dtstart $$,
  $$ values
     ('Inyección'::text, 'FREQ=WEEKLY;UNTIL=20260202T025959Z'::text, '2026-02-01'::date, false),
     ('Inyección (nueva dosis)'::text, 'FREQ=WEEKLY;COUNT=5'::text, '2026-03-02'::date, true) $$,
  'update following splits the series: UNTIL in UTC for timed events, new series keeps its own COUNT'
);
select is(
  (select dtstart from public.items where title = 'Inyección (nueva dosis)'),
  '2026-02-02 09:00:00'::timestamp,
  'new series starts at the occurrence keeping the local time'
);
select is(
  (select count(*)::int from public.reminders r join public.items i on i.id = r.item_id where i.title = 'Inyección (nueva dosis)'),
  1, 'reminders are copied to the new series'
);
select throws_ok(
  $$ select public.update_item((select id from public.items where title = 'Inyección (nueva dosis)'), '{"title": "x"}', 'following', '2026-02-16') $$,
  '22023', 'count_requires_rrule', 'splitting a COUNT series needs the new rrule from @gp/core'
);

-- -------------------------------------------------------- update this
select public.update_item(
  (select id from public.items where title = 'Curso'),
  '{"dtstart": "2026-02-10T00:00:00", "title": "Curso (movido)"}', 'this', '2026-02-09'
);
select results_eq(
  $$ select occurrence_date, dtstart, title from public.item_exceptions where title = 'Curso (movido)' $$,
  $$ values ('2026-02-09'::date, '2026-02-10 00:00:00'::timestamp, 'Curso (movido)'::text) $$,
  'update this occurrence stores an override'
);
select throws_ok(
  $$ select public.update_item((select id from public.items where title = 'Curso'), '{"rrule": "FREQ=DAILY"}', 'this', '2026-02-16') $$,
  '22023', 'invalid_field', 'series fields cannot be overridden per occurrence'
);

-- ------------------------------------------------------ goals, atomicity
select public.create_goal('{"title": "Bajar a 85", "start_date": "2026-01-01", "end_date": "2026-06-30"}');
update public.items set goal_id = (select id from public.goals where title = 'Bajar a 85') where title in ('Peso', 'Curso');

reset role;
-- Make the second step of delete_goal fail: nothing must be left half done.
create function pg_temp.boom() returns trigger language plpgsql as $$
begin raise exception 'boom'; end $$;
create trigger boom before update of deleted_at on public.goals for each row execute function pg_temp.boom();
set local role authenticated;

select throws_ok(
  $$ select public.delete_goal((select id from public.goals where title = 'Bajar a 85'), true) $$,
  'P0001', 'boom', 'delete_goal fails as a whole'
);
select is(
  (select count(*)::int from public.items where goal_id is not null and deleted_at is null),
  2, 'items were not deleted when the goal deletion failed (atomic)'
);

reset role;
drop trigger boom on public.goals;
set local role authenticated;

select public.delete_goal((select id from public.goals where title = 'Bajar a 85'), true);
select results_eq(
  $$ select (select count(*)::int from public.goals where deleted_at is null),
            (select count(*)::int from public.items where title in ('Peso', 'Curso') and deleted_at is not null) $$,
  $$ values (0, 2) $$,
  'delete_goal with items removes goal and items in one call'
);

-- ------------------------------------------------------------------ undo
select public.update_item((select id from public.items where title = 'Recital'), '{"title": "Recital (cambiado)"}');
select public.undo((select max(action_id) from public.audit_log where action = 'item.update'));
select is(
  (select count(*)::int from public.items where title = 'Recital'), 1,
  'undo restores the previous version'
);

select public.update_item((select id from public.items where title = 'Recital'), '{"notes": "campo"}');
select public.update_item((select id from public.items where title = 'Recital'), '{"notes": "platea"}');
select throws_ok(
  format('select public.undo(%s)', (
    select min(action_id) from public.audit_log a
    where a.action = 'item.update' and a.reverted_at is null and a.after ->> 'notes' = 'campo'
  )),
  'P0001', 'action_superseded', 'undo refuses when a later action touched the same row'
);

-- ------------------------------------------------------------ range query
select is(
  (select array_agg(title order by title) from public.items_in_range('2026-03-01', '2026-03-31')),
  array['Dentista', 'Inyección (nueva dosis)'],
  'items_in_range returns series overlapping the range (not deleted, not ended)'
);
select is(
  (select count(*)::int from public.items_in_range('2026-11-21', '2026-11-21')),
  1, 'items_in_range catches an event that started the day before'
);

select * from finish();
rollback;
