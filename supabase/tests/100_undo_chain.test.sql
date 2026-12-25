-- J1: several changes undone one after the other. Undoing or redoing leaves a later entry
-- on the same row, so what counts is whether the change is still there.
begin;
select plan(95);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'beto@test.local');

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true),
    set_config('app.action_id', '', true), set_config('app.action', '', true);
$$;
-- What each change answered, by name; undoing "x" is remembered as "x undone".
create temp table did (k text primary key, id uuid, action bigint);
create function pg_temp.note(p_k text, p_answer jsonb) returns void language sql as $$
  insert into pg_temp.did values (p_k, (p_answer #>> '{item,id}')::uuid, (p_answer ->> 'action_id')::bigint);
$$;
create function pg_temp.back(p_k text) returns text language plpgsql as $$
begin
  insert into pg_temp.did
  select p_k || ' undone', null, (public.undo(d.action) ->> 'action_id')::bigint from pg_temp.did d where d.k = p_k;
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from pg_temp.did where k = p_k $$;
create function pg_temp.seen(p_k text) returns text language sql as $$
  select coalesce((
    select title || coalesce(' · ' || notes, '') || case when deleted_at is null then '' else ' (trash)' end
    from public.items where id = (select id from pg_temp.did where k = p_k)
  ), 'gone');
$$;
grant all on did to authenticated;
grant execute on function pg_temp.as_user(text), pg_temp.note(text, jsonb), pg_temp.back(text), pg_temp.id(text), pg_temp.seen(text) to authenticated;

set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');

-- ------------------------------------------------------- back to the start
select pg_temp.note('new', public.create_item('{"kind": "habit", "title": "Leer", "dtstart": "2030-01-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('20', public.update_item(pg_temp.id('new'), '{"title": "Leer 20"}'));
select pg_temp.note('30', public.update_item(pg_temp.id('new'), '{"title": "Leer 30"}'));
select pg_temp.note('night', public.update_item(pg_temp.id('new'), '{"notes": "De noche"}'));

select is(pg_temp.back('20'), 'action_superseded', 'a change with a newer one on top stays');
select is(pg_temp.back('30'), 'ok', 'a later change to something else does not get in the way');
select is(pg_temp.seen('new'), 'Leer 20 · De noche', 'and it is kept');
select is(pg_temp.back('new'), 'action_superseded', 'the creation waits until everything else is undone');
select is(pg_temp.back('20'), 'ok', 'once the newer one is undone, the one before can be');
select is(pg_temp.back('night'), 'ok', 'and the next');
select is(pg_temp.seen('new'), 'Leer', 'the item is as it was created');
-- The log keeps times as text: another time zone writes them differently.
set local timezone = 'Asia/Tokyo';
select is(pg_temp.back('new'), 'ok', 'so the creation can be undone too');
select is(pg_temp.seen('new'), 'gone', 'and nothing is left');

-- ----------------------------------------------------------- and forward
select is(pg_temp.back('new undone'), 'ok', 'each undo can be undone: the item is back');
set local timezone = 'UTC';
select is(pg_temp.back('night undone'), 'ok', 'then the notes');
select is(pg_temp.back('30 undone'), 'action_superseded', 'not out of order');
select is(pg_temp.back('20 undone'), 'ok', 'the first title');
select is(pg_temp.back('30 undone'), 'ok', 'the second one');
select is(pg_temp.seen('new'), 'Leer 30 · De noche', 'and everything is as before the first undo');
select is(pg_temp.back('30'), 'action_not_found', 'what was undone is not undone twice');

-- ---------------------------------------------------------------- a record
select pg_temp.note('tick', public.set_entry(pg_temp.id('new'), '2030-01-05', 'done'));
select pg_temp.note('untick', public.set_entry(pg_temp.id('new'), '2030-01-05', 'undone'));
select is(pg_temp.back('tick'), 'action_superseded', 'a tick taken away later stays');
select is(pg_temp.back('untick') || ', ' || pg_temp.back('tick'), 'ok, ok', 'both go, newest first');
select is((select count(*)::int from public.entries where item_id = pg_temp.id('new')), 0, 'and the day has no record');

-- ------------------------------------------------- the schedule is one thing
select pg_temp.note('shift', public.create_item('{"kind": "event", "title": "Turno", "all_day": false, "dtstart": "2030-02-01T10:00", "tzid": "UTC", "duration_minutes": 30}'));
select pg_temp.note('later', public.update_item(pg_temp.id('shift'), '{"dtstart": "2030-02-01T11:00"}'));
select pg_temp.note('daily', public.update_item(pg_temp.id('shift'), '{"rrule": "FREQ=DAILY"}'));
select is(pg_temp.back('later'), 'action_superseded', 'the time does not go back under a rule set for the new one');
select is(pg_temp.back('daily') || ', ' || pg_temp.back('later'), 'ok, ok', 'the rule first, then the time');
select is(
  (select dtstart || ' ' || series_end || ' ' || coalesce(rrule, 'once') from public.items where id = pg_temp.id('shift')),
  '2030-02-01 10:00:00 2030-02-01 once', 'and the schedule is the first one'
);

-- --------------------------------------------------------------- the trash
select pg_temp.note('long', public.update_item(pg_temp.id('shift'), '{"duration_minutes": 45}'));
select pg_temp.note('trash', public.delete_item(pg_temp.id('shift')));
select is(pg_temp.back('shift'), 'action_superseded', 'something in the trash is not erased by undoing its creation');
select is(
  pg_temp.back('trash') || ', ' || pg_temp.back('long') || ', ' || pg_temp.back('shift'), 'ok, ok, ok',
  'out of the trash, the change, the creation'
);
select is(pg_temp.seen('shift'), 'gone', 'and it is gone');
select is(
  (select count(*)::int from public.reminders where item_id = pg_temp.id('shift')), 0, 'with its reminder'
);

-- ------------------------------------------------------------ a split series
select pg_temp.note('serie', public.create_item('{"kind": "habit", "title": "Correr", "dtstart": "2030-03-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('ran', public.set_entry(pg_temp.id('serie'), '2030-03-12', 'done'));
select pg_temp.note('split', public.update_item(pg_temp.id('serie'), '{"title": "Correr 5k"}', 'following', '2030-03-10'));
select pg_temp.note('10k', public.update_item(pg_temp.id('split'), '{"title": "Correr 10k"}'));
select is(pg_temp.back('split'), 'action_superseded', 'a split whose new part was edited stays');
select is(pg_temp.back('10k') || ', ' || pg_temp.back('split'), 'ok, ok', 'the edit first, then the split');
select is(
  (select title || ' ' || coalesce(series_end::text, 'open') from public.items where id = pg_temp.id('serie')),
  'Correr open', 'the series is one again'
);
select is(
  (select count(*)::int from public.entries where item_id = pg_temp.id('serie') and occurrence_date = '2030-03-12'),
  1, 'with its record'
);
select is(pg_temp.back('ran') || ', ' || pg_temp.back('serie'), 'ok, ok', 'and it can be undone up to its creation');

-- ----------------------------------------------------------------- a goal
select public.create_goal('{"title": "Maratón", "start_date": "2030-04-01", "end_date": "2030-12-31"}');
select pg_temp.note('plan', public.create_item(jsonb_build_object(
  'kind', 'habit', 'title', 'Fondo', 'dtstart', '2030-04-01', 'rrule', 'FREQ=WEEKLY',
  'goal_id', (select id from public.goals where title = 'Maratón'))));
select pg_temp.note('goal gone', public.delete_goal((select id from public.goals where title = 'Maratón'), true));
select is(pg_temp.back('plan'), 'action_superseded', 'an item deleted with its goal waits for it');
select is(pg_temp.back('goal gone') || ', ' || pg_temp.back('plan'), 'ok, ok', 'the goal back, then the item');

-- --------------------------------------- what comes back finds its place taken
select pg_temp.note('call', public.create_item('{"kind": "event", "title": "Llamar", "all_day": false, "dtstart": "2030-05-01T10:00", "tzid": "UTC", "duration_minutes": 15}'));
select set_config('app.action_id', '-91', true);
delete from public.reminders where item_id = pg_temp.id('call');
insert into did values ('silent', null, -91);
select set_config('app.action_id', '-92', true);
insert into public.reminders (item_id, offset_minutes) values (pg_temp.id('call'), 60);
insert into did values ('again', null, -92);
select is(pg_temp.back('silent'), 'action_superseded', 'a reminder set again is not brought back twice: said as such');
select is(
  (select count(*)::int from public.reminders where item_id = pg_temp.id('call')), 1, 'and the one there stays'
);
select is(pg_temp.back('again') || ', ' || pg_temp.back('silent'), 'ok, ok', 'without the new one it is back');
select is(
  (select array_agg(offset_minutes) from public.reminders where item_id = pg_temp.id('call')), array[60], 'once'
);

-- ------------------------------------------------- what a split takes with it
-- The new part is a copy of the old one and keeps the days from there on. So a change made
-- before the split waits for it, and the split waits for what was done to the old part since.
select pg_temp.note('pill', public.create_item('{"kind": "habit", "title": "Pastilla", "all_day": false, "dtstart": "2030-06-01T23:00", "tzid": "America/Argentina/Buenos_Aires", "duration_minutes": 15, "rrule": "FREQ=DAILY"}'));
select pg_temp.note('new pill', public.update_item(pg_temp.id('pill'), '{"title": "Pastilla nueva"}', 'following', '2030-06-10'));
select pg_temp.note('pill gone', public.delete_item(pg_temp.id('pill')));
select is(pg_temp.back('new pill'), 'action_superseded', 'a split stays while its old part is in the trash');
select is(pg_temp.seen('new pill'), 'Pastilla nueva', 'so the part in use is not lost');
select is(pg_temp.back('pill gone') || ', ' || pg_temp.back('new pill'), 'ok, ok', 'the old part back, then the split');
select is(pg_temp.seen('pill') || ', ' || pg_temp.seen('new pill'), 'Pastilla, gone', 'and it is one series, not in the trash');

insert into did select 'fit', (r #>> '{goal,id}')::uuid, (r ->> 'action_id')::bigint
from (select public.create_goal('{"title": "En forma", "start_date": "2030-06-01", "end_date": "2030-12-31"}') as r) g;
select pg_temp.note('swim', public.create_item(jsonb_build_object(
  'kind', 'habit', 'title', 'Nadar', 'dtstart', '2030-06-01', 'rrule', 'FREQ=DAILY', 'goal_id', pg_temp.id('fit'))));
select pg_temp.note('swim on', public.update_item(pg_temp.id('swim'), '{"goal_id": null}', 'following', '2030-06-10'));
select pg_temp.note('fit gone', public.delete_goal(pg_temp.id('fit'), true));
select is(pg_temp.back('swim on'), 'action_superseded', 'the same when the old part went with its goal');
select is(pg_temp.back('fit gone') || ', ' || pg_temp.back('swim on'), 'ok, ok', 'the goal back, then the split');

select pg_temp.note('therapy', public.create_item('{"kind": "habit", "title": "Terapia", "dtstart": "2030-06-01", "rrule": "FREQ=DAILY", "visibility": "private"}'));
select pg_temp.note('shown', public.update_item(pg_temp.id('therapy'), '{"visibility": "friends"}'));
select pg_temp.note('evening', public.update_item(pg_temp.id('therapy'), '{"title": "Terapia 18 h"}', 'following', '2030-06-10'));
select is(pg_temp.back('shown'), 'action_superseded', 'hiding only the old part would leave the days ahead open to friends');
select is(pg_temp.back('evening'), 'ok', 'the split first');
select pg_temp.note('hidden', public.update_item(pg_temp.id('therapy'), '{"visibility": "private"}'));
select is(pg_temp.back('evening undone'), 'action_superseded', 'doing it again would open them once more');
select is(pg_temp.back('hidden') || ', ' || pg_temp.back('shown'), 'ok, ok', 'then the change');
select results_eq(
  $$ select visibility from public.items where pg_temp.id('therapy') in (id, split_from) $$,
  $$ values ('private') $$, 'and all of it is private'
);
select pg_temp.note('morning', public.update_item(pg_temp.id('therapy'), '{"title": "Terapia 9 h"}', 'following', '2030-06-10'));
select pg_temp.note('past shown', public.update_item(pg_temp.id('therapy'), '{"visibility": "friends"}'));
select is(pg_temp.back('morning'), 'action_superseded', 'days ahead do not join a past that was opened since');
select is(pg_temp.back('past shown') || ', ' || pg_temp.back('morning'), 'ok, ok', 'they do once it is closed');

select pg_temp.note('yoga', public.create_item('{"kind": "habit", "title": "Yoga", "dtstart": "2030-06-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('yoga 5', public.set_entry(pg_temp.id('yoga'), '2030-06-05', 'done'));
select pg_temp.note('yoga 20', public.set_entry(pg_temp.id('yoga'), '2030-06-20', 'done'));
select pg_temp.note('long 20', public.update_item(pg_temp.id('yoga'), '{"title": "Yoga largo"}', 'this', '2030-06-20'));
select pg_temp.note('no 5', public.delete_item(pg_temp.id('yoga'), 'this', '2030-06-05'));
select pg_temp.note('no 20', public.delete_item(pg_temp.id('yoga'), 'this', '2030-06-20'));
select pg_temp.note('home', public.update_item(pg_temp.id('yoga'), '{"title": "Yoga en casa"}', 'following', '2030-06-10'));
select is(pg_temp.back('no 20'), 'action_superseded', 'a deleted day that is in the new part now waits for the split');
select is(pg_temp.back('no 5'), 'ok', 'one that stayed in the old part does not');
select is(pg_temp.back('home') || ', ' || pg_temp.back('no 20'), 'ok, ok', 'the split first, then the day');
select results_eq(
  $$ select occurrence_date from public.entries where item_id = pg_temp.id('yoga') order by 1 $$,
  $$ values ('2030-06-05'::date), ('2030-06-20'::date) $$, 'and both records are where they were'
);

select pg_temp.note('bike', public.create_item('{"kind": "habit", "title": "Bici", "dtstart": "2030-06-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('bike 8', public.set_entry(pg_temp.id('bike'), '2030-06-08', 'done'));
select pg_temp.note('road bike', public.update_item(pg_temp.id('bike'), '{"title": "Bici de ruta"}', 'following', '2030-06-15'));
select pg_temp.note('no more', public.delete_item(pg_temp.id('bike'), 'following', '2030-06-05'));
select is(pg_temp.back('no more'), 'ok', 'days deleted in the old part after a split come back to it');
select is(
  (select count(*)::int from public.entries where item_id = pg_temp.id('bike') and occurrence_date = '2030-06-08'), 1, 'with their records'
);

select pg_temp.note('class', public.create_item('{"kind": "event", "title": "Clase", "all_day": false, "dtstart": "2030-06-01T10:00", "tzid": "UTC", "duration_minutes": 30, "rrule": "FREQ=DAILY"}'));
select set_config('app.action_id', '-93', true);
delete from public.reminders where item_id = pg_temp.id('class');
insert into did values ('no warning', null, -93);
select pg_temp.note('class 2', public.update_item(pg_temp.id('class'), '{"title": "Clase nueva"}', 'following', '2030-06-10'));
select is(pg_temp.back('no warning'), 'action_superseded', 'a reminder would come back only to the old part');
select is(pg_temp.back('class 2') || ', ' || pg_temp.back('no warning'), 'ok, ok', 'so it waits too');

-- ------------------------------------------------------- a goal that is gone
insert into did select k, (r #>> '{goal,id}')::uuid, (r ->> 'action_id')::bigint
from (
  select k, public.create_goal(jsonb_build_object('title', k, 'start_date', '2030-06-01', 'end_date', '2030-12-31')) as r
  from unnest(array['10 km', '21 km']) k
) g;
select pg_temp.note('pace', public.create_item(jsonb_build_object(
  'kind', 'task', 'title', 'Ritmo', 'dtstart', '2030-06-01', 'goal_id', pg_temp.id('10 km'))));
select pg_temp.note('to 21', public.update_item(pg_temp.id('pace'), jsonb_build_object('goal_id', pg_temp.id('21 km'))));
select is(pg_temp.back('10 km'), 'ok', 'a goal with nothing left in it can be undone');
select is(pg_temp.back('to 21'), 'action_superseded', 'then its item can not go back to it: said as such');

-- ------------------------------------------------------ while in the trash
insert into did select 'sea', (r #>> '{goal,id}')::uuid, (r ->> 'action_id')::bigint
from (select public.create_goal('{"title": "Cruzar a nado", "start_date": "2030-07-01", "end_date": "2030-12-31"}') as r) g;
select pg_temp.note('laps', public.create_item(jsonb_build_object(
  'kind', 'habit', 'title', 'Largos', 'dtstart', '2030-07-01', 'rrule', 'FREQ=DAILY', 'goal_id', pg_temp.id('sea'))));
select pg_temp.note('laps 50', public.update_item(pg_temp.id('laps'), '{"title": "Largos de 50"}'));
select pg_temp.note('sea gone', public.delete_goal(pg_temp.id('sea'), false));
select pg_temp.note('laps gone', public.delete_item(pg_temp.id('laps')));
select is(pg_temp.back('laps 50'), 'ok', 'a change to something in the trash can be undone');
select is(pg_temp.back('sea gone'), 'ok', 'and a goal comes back even if one of its items was deleted since');
select is(
  pg_temp.seen('laps') || case when (select goal_id from public.items where id = pg_temp.id('laps')) = pg_temp.id('sea') then ', in its goal' else '' end,
  'Largos (trash), in its goal', 'the item stays in the trash, with both undone'
);
select is(pg_temp.back('laps gone'), 'ok', 'and it still comes out');
select pg_temp.note('laps out', public.delete_item(pg_temp.id('laps')));
select pg_temp.note('sea out', public.delete_goal(pg_temp.id('sea'), false));
select is(pg_temp.back('laps out') || ', ' || pg_temp.back('sea out'), 'ok, ok', 'also when the item was deleted before its goal');
select is(
  pg_temp.seen('laps') || case when (select goal_id from public.items where id = pg_temp.id('laps')) = pg_temp.id('sea') then ', in its goal' else '' end,
  'Largos, in its goal', 'and everything is where it was'
);

-- ------------------------------------------ a split, all the way there and back
select pg_temp.note('guitar', public.create_item('{"kind": "habit", "title": "Guitarra", "dtstart": "2030-07-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('band', public.update_item(pg_temp.id('guitar'), '{"title": "Ensayo"}', 'following', '2030-07-20'));
select pg_temp.note('break', public.delete_item(pg_temp.id('guitar'), 'following', '2030-07-10'));
select is(
  pg_temp.back('break') || ', ' || pg_temp.back('band') || ', ' || pg_temp.back('guitar'), 'ok, ok, ok',
  'a split series goes back to nothing'
);
select is(
  pg_temp.back('guitar undone') || ', ' || pg_temp.back('band undone') || ', ' || pg_temp.back('break undone'), 'ok, ok, ok',
  'and forward to the last change: the new part was already there when that one was made'
);
select results_eq(
  $$ select title, series_end from public.items where pg_temp.id('guitar') in (id, split_from) order by dtstart $$,
  $$ values ('Guitarra', '2030-07-09'::date), ('Ensayo', null) $$, 'with both parts as they were'
);

select pg_temp.note('plank', public.create_item('{"kind": "habit", "title": "Plancha", "dtstart": "2030-07-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('plank 12', public.set_entry(pg_temp.id('plank'), '2030-07-12', 'done'));
select pg_temp.note('2 min', public.update_item(pg_temp.id('plank'), '{"title": "Plancha 2 min"}', 'following', '2030-07-10'));
select is(pg_temp.back('plank 12'), 'ok', 'a record is undone in the part where the split left it');
select is(
  (select count(*)::int from public.entries where item_id in (pg_temp.id('plank'), pg_temp.id('2 min'))), 0, 'and neither part has it'
);
select is(pg_temp.back('plank 12 undone') || ', ' || pg_temp.back('2 min'), 'ok, ok', 'back again, and the split undone');
select is(
  (select count(*)::int from public.entries where item_id = pg_temp.id('plank') and occurrence_date = '2030-07-12'), 1,
  'it is in the one series left'
);
select is(pg_temp.back('plank 12 undone undone') || ', ' || pg_temp.back('plank'), 'ok, ok', 'from where it can be undone too');

-- The last shift of the old part ends on the first day of the new one.
select pg_temp.note('guard', public.create_item('{"kind": "event", "title": "Guardia", "all_day": false, "dtstart": "2030-07-01T08:00", "tzid": "UTC", "duration_minutes": 1500, "rrule": "FREQ=DAILY"}'));
select pg_temp.note('off', public.delete_item(pg_temp.id('guard'), 'this', '2030-07-11'));
select is(pg_temp.back('off'), 'ok', 'a day off taken back');
select pg_temp.note('guard 2', public.update_item(pg_temp.id('guard'), '{"title": "Guardia nueva"}', 'following', '2030-07-11'));
select is(pg_temp.back('off undone'), 'action_superseded', 'is not given again to the old part, where nobody would see it');

-- Undone a second time, the history tells the split in other rows. Done again, it moves only
-- what it moved before: whatever came to the series in between would stay in the first part.
select pg_temp.note('diary', public.create_item('{"kind": "habit", "title": "Diario", "dtstart": "2030-08-01", "rrule": "FREQ=DAILY", "visibility": "friends"}'));
select pg_temp.note('nights', public.update_item(pg_temp.id('diary'), '{"title": "Diario de noche"}', 'following', '2030-08-10'));
select is(
  pg_temp.back('nights') || ', ' || pg_temp.back('nights undone') || ', ' || pg_temp.back('nights undone undone'), 'ok, ok, ok',
  'a split undone, done again and undone once more'
);
insert into did select 'nights again', null, action from did where k = 'nights undone undone undone';
select pg_temp.note('diary hidden', public.update_item(pg_temp.id('diary'), '{"visibility": "private"}'));
select is(
  pg_temp.back('nights again') || ', ' || pg_temp.back('diary hidden'), 'action_superseded, ok',
  'a series made private since does not get back a part open to friends'
);
select pg_temp.note('diary gone', public.delete_item(pg_temp.id('diary')));
select is(
  pg_temp.back('nights again') || ', ' || pg_temp.back('diary gone'), 'action_superseded, ok',
  'nor one in the trash a part in use'
);
reset role;
insert into public.item_members (item_id, user_id) values (pg_temp.id('diary'), '00000000-0000-0000-0000-0000000000b1');
set local role authenticated;
select is(pg_temp.back('nights again'), 'action_superseded', 'nor is it split without someone who joined since');
reset role;
delete from public.item_members where item_id = pg_temp.id('diary');
insert into public.reactions (from_user_id, to_user_id, item_id, occurrence_date, kind)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', pg_temp.id('diary'), '2030-08-12', 'kudos');
set local role authenticated;
select is(pg_temp.back('nights again'), 'action_superseded', 'without a cheer');
reset role;
delete from public.reactions where item_id = pg_temp.id('diary');
set local role authenticated;
select pg_temp.note('diary 12', public.set_entry(pg_temp.id('diary'), '2030-08-12', 'done'));
select is(
  pg_temp.back('nights again') || ', ' || pg_temp.back('diary 12'), 'action_superseded, ok', 'without a day recorded'
);
select pg_temp.note('no 12', public.delete_item(pg_temp.id('diary'), 'this', '2030-08-12'));
select is(
  pg_temp.back('nights again') || ', ' || pg_temp.back('no 12'), 'action_superseded, ok', 'or without a day off'
);
select pg_temp.note('diary 9', public.set_entry(pg_temp.id('diary'), '2030-08-09', 'done'));
select is(pg_temp.back('nights again'), 'ok', 'what is in the days of the first part stays there and is not in the way');
select results_eq(
  $$ select title, series_end from public.items where pg_temp.id('diary') in (id, split_from) order by dtstart $$,
  $$ values ('Diario', '2030-08-09'::date), ('Diario de noche', null) $$, 'and there are two parts again'
);

select pg_temp.note('walk', public.create_item('{"kind": "habit", "title": "Caminar", "dtstart": "2030-08-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('after a rest', public.update_item(pg_temp.id('walk'), '{"dtstart": "2030-08-15"}', 'following', '2030-08-10'));
select is(pg_temp.back('after a rest'), 'ok', 'a second part that starts days after the first one ends');
select pg_temp.note('walk 12', public.set_entry(pg_temp.id('walk'), '2030-08-12', 'done'));
select is(pg_temp.back('after a rest undone'), 'action_superseded', 'does not leave out what was recorded between them');
select is(pg_temp.back('walk 12') || ', ' || pg_temp.back('after a rest undone'), 'ok, ok', 'that one first');

select pg_temp.note('pills', public.create_item('{"kind": "habit", "title": "Pastillas", "dtstart": "2030-08-01", "rrule": "FREQ=DAILY"}'));
select pg_temp.note('pills later', public.update_item(pg_temp.id('pills'), '{"title": "Pastillas nuevas"}', 'following', '2030-08-10'));
insert into public.reminders (item_id, offset_minutes) values (pg_temp.id('pills later'), 5);
select is(
  pg_temp.back('pills later') || ', ' || pg_temp.back('pills later undone') || ', ' || pg_temp.back('pills later undone undone'),
  'ok, ok, ok', 'a reminder added to the second part is not in the way of undoing it, doing it again and undoing it'
);
select is(
  (select array_agg(offset_minutes) from public.reminders where item_id = pg_temp.id('pills')), array[5], 'and the first part has it, once'
);

-- ------------------------------------------ what a new item had goes with it
select pg_temp.note('dentist', public.create_item(
  '{"kind": "event", "title": "Dentista", "all_day": false, "dtstart": "2030-07-03T10:00", "tzid": "UTC", "duration_minutes": 30}', '{60,1440}'));
select set_config('app.action_id', '-94', true);
delete from public.reminders where item_id = pg_temp.id('dentist') and offset_minutes = 60;
insert into did values ('one less', null, -94);
select is(pg_temp.back('dentist'), 'ok', 'a creation can be undone after taking away one of its reminders');
select is(pg_temp.back('one less'), 'action_superseded', 'which has nowhere to come back to');
select is(pg_temp.back('dentist undone') || ', ' || pg_temp.back('one less'), 'ok, ok', 'until the item is back');
select is(
  (select array_agg(offset_minutes order by offset_minutes) from public.reminders where item_id = pg_temp.id('dentist')), array[60, 1440],
  'with both'
);

-- ----------------------------------------------------------- someone else's
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select is(pg_temp.back('call'), 'action_not_found', 'nobody undoes what another person did');

select * from finish();
rollback;
