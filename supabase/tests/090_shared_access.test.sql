-- J1: shared data changes only through its functions, splitting a shared series carries
-- everyone, one browser belongs to one person, a connected AI's token stays out.
begin;
select plan(86);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'beto@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'caro@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'dani@test.local'),
  ('00000000-0000-0000-0000-0000000000e1', 'elsa@test.local');
update public.profiles set username = 'zz_ana' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set username = 'zz_beto' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set username = 'zz_caro' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set username = 'zz_dani' where id = '00000000-0000-0000-0000-0000000000d1';

-- Another person means another request: the action of the last one is over.
create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true),
    set_config('app.action_id', '', true), set_config('app.action', '', true);
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create temp table ids (k text primary key, id uuid, action bigint);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from pg_temp.ids where k = p_k $$;
grant execute on function pg_temp.id(text) to authenticated;

-- ------------------------------------------------------------- friendships
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.create_item('{"kind": "habit", "title": "Diario", "dtstart": "2020-01-01", "rrule": "FREQ=DAILY", "visibility": "friends"}');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.send_friend_request('zz_ana');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ update public.friendships set requester_id = '00000000-0000-0000-0000-0000000000d1', status = 'accepted' $$,
  '42501', null, 'a request received cannot be rewritten to come from someone else'
);
select throws_ok(
  $$ update public.friendships set status = 'accepted' $$,
  '42501', null, 'nor answered around its function'
);
select throws_ok(
  $$ insert into public.friendships (requester_id, addressee_id)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1') $$,
  '42501', null, 'nor created around its function'
);
select is(public.profile_card('zz_dani') -> 'items', '[]'::jsonb, 'a stranger''s friends-only items stay hidden');
select is(public.send_friend_request('zz_beto'), 'accepted', 'asking back still accepts');
select is(public.send_friend_request('zz_caro'), 'requested', 'ana asks caro');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select lives_ok(
  $$ select public.respond_friend_request((select friendship_id from public.list_friends() where username = 'zz_ana'), true) $$,
  'answering a request still works'
);

-- ----------------------------------------------------------------- members
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'item', (public.create_item('{"kind": "event", "title": "Cena", "all_day": true, "dtstart": "2030-01-10"}') #>> '{item,id}')::uuid;
select public.share_item(pg_temp.id('item'), '00000000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$ update public.item_members set user_id = '00000000-0000-0000-0000-0000000000d1'
     where item_id = pg_temp.id('item') and user_id = '00000000-0000-0000-0000-0000000000b1' $$,
  '42501', null, 'an owner cannot put a stranger in an item'
);
select throws_ok(
  $$ update public.item_members set role = 'owner' where item_id = pg_temp.id('item') $$,
  '42501', null, 'nor change roles'
);
update public.item_members set notify = false where item_id = pg_temp.id('item');
select results_eq(
  $$ select user_id, notify from public.item_members where item_id = pg_temp.id('item') order by user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, false), ('00000000-0000-0000-0000-0000000000b1'::uuid, true) $$,
  'each person switches only their own notifications'
);

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
insert into ids select 'beto', (public.create_item('{"kind": "task", "title": "De beto", "all_day": true, "dtstart": "2030-01-10"}') #>> '{item,id}')::uuid;
select public.share_item(pg_temp.id('beto'), '00000000-0000-0000-0000-0000000000a1');
insert into public.reminders (item_id, user_id, offset_minutes) values
  (pg_temp.id('item'), '00000000-0000-0000-0000-0000000000b1', 30),
  (pg_temp.id('beto'), '00000000-0000-0000-0000-0000000000b1', 30);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.reminders (item_id, user_id, offset_minutes) values (pg_temp.id('item'), '00000000-0000-0000-0000-0000000000a1', 10);
delete from public.item_members where item_id = pg_temp.id('item') and user_id = '00000000-0000-0000-0000-0000000000b1';
select is(
  (select count(*)::int from public.audit_log where before ->> 'user_id' = '00000000-0000-0000-0000-0000000000b1'),
  0, 'removing someone leaves nothing of theirs in the owner''s history'
);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$ update public.item_members set item_id = pg_temp.id('item')
     where item_id = pg_temp.id('beto') and user_id = '00000000-0000-0000-0000-0000000000b1' $$,
  '42501', null, 'someone removed cannot walk back in'
);
reset role;
select results_eq(
  $$ select item_id, user_id from public.reminders where item_id in (pg_temp.id('item'), pg_temp.id('beto')) order by user_id $$,
  $$ values (pg_temp.id('item'), '00000000-0000-0000-0000-0000000000a1'::uuid), (pg_temp.id('beto'), '00000000-0000-0000-0000-0000000000b1'::uuid) $$,
  'and gets no more reminders of it; the owner''s and their other items'' stay'
);
insert into public.reminders (item_id, user_id, offset_minutes) values (pg_temp.id('beto'), '00000000-0000-0000-0000-0000000000a1', 5);
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
delete from public.item_members where item_id = pg_temp.id('beto') and user_id = '00000000-0000-0000-0000-0000000000a1';
reset role;
select is(
  (select count(*)::int from public.reminders where item_id = pg_temp.id('beto') and user_id = '00000000-0000-0000-0000-0000000000a1'),
  0, 'leaving drops them too'
);

-- ------------------------------------------------------------------- trash
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'trash', (public.create_item(jsonb_build_object('kind', 'habit', 'title', 'A la papelera', 'all_day', true,
  'dtstart', current_date, 'rrule', 'FREQ=DAILY')) #>> '{item,id}')::uuid;
select public.share_item(pg_temp.id('trash'), '00000000-0000-0000-0000-0000000000b1');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
insert into public.reminders (item_id, user_id, offset_minutes) values (pg_temp.id('trash'), '00000000-0000-0000-0000-0000000000b1', 0);
select is((select count(*)::int from public.items where id = pg_temp.id('trash')), 1, 'a member sees the item');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
update ids set action = (public.delete_item(pg_temp.id('trash')) ->> 'action_id')::bigint where k = 'trash';
select is((select count(*)::int from public.items where id = pg_temp.id('trash')), 1, 'the owner still finds it in the trash');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.items where id = pg_temp.id('trash')), 0, 'the member doesn''t');
select throws_ok(
  $$ select public.set_entry(pg_temp.id('trash'), current_date, 'done') $$,
  null, null, 'nor records on it'
);
reset role;
select is(
  (select count(*)::int from public.reminders_to_schedule(500) where (item ->> 'id')::uuid = pg_temp.id('trash')),
  0, 'nor gets its reminders'
);
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.undo((select action from ids where k = 'trash'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.items where id = pg_temp.id('trash')), 1, 'restored, it comes back for the member');

-- ------------------------------------------------ splitting a shared series
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'old', (public.create_item('{"kind": "habit", "title": "Gym", "dtstart": "2030-01-01", "rrule": "FREQ=DAILY"}') #>> '{item,id}')::uuid;
select public.share_item(pg_temp.id('old'), '00000000-0000-0000-0000-0000000000b1');
select public.share_item(pg_temp.id('old'), '00000000-0000-0000-0000-0000000000c1');
select public.set_entry(pg_temp.id('old'), '2030-01-05', 'done');
select public.set_entry(pg_temp.id('old'), '2030-01-12', 'done');
insert into public.reminders (item_id, user_id, offset_minutes) values (pg_temp.id('old'), '00000000-0000-0000-0000-0000000000a1', 10);
insert into public.invites (kind, item_id, token_hash) values ('item', pg_temp.id('old'), repeat('e', 64));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
update public.item_members set notify = false where item_id = pg_temp.id('old') and user_id = '00000000-0000-0000-0000-0000000000b1';
select public.set_entry(pg_temp.id('old'), '2030-01-05', 'done');
select public.set_entry(pg_temp.id('old'), '2030-01-12', 'done', 'nota de beto');
insert into public.reminders (item_id, user_id, offset_minutes) values (pg_temp.id('old'), '00000000-0000-0000-0000-0000000000b1', 45);
insert into public.reactions (to_user_id, item_id, occurrence_date) values ('00000000-0000-0000-0000-0000000000a1', pg_temp.id('old'), '2030-01-12');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table split as select public.update_item(pg_temp.id('old'), '{"title": "Gym v2"}', 'following', '2030-01-10') as r;
insert into ids select 'new', (r #>> '{item,id}')::uuid, (r ->> 'action_id')::bigint from split;
select isnt(pg_temp.id('new'), null, '"this and following" works on a shared series');
reset role;
select results_eq(
  $$ select user_id, role, notify from public.item_members where item_id = pg_temp.id('new') order by user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, 'owner'::text, true),
            ('00000000-0000-0000-0000-0000000000b1'::uuid, 'member'::text, false),
            ('00000000-0000-0000-0000-0000000000c1'::uuid, 'member'::text, true) $$,
  'everyone goes along, with their own switch'
);
select results_eq(
  $$ select user_id, item_id = pg_temp.id('new'), occurrence_date from public.entries
     where item_id in (pg_temp.id('old'), pg_temp.id('new')) order by occurrence_date, user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, false, '2030-01-05'::date), ('00000000-0000-0000-0000-0000000000b1'::uuid, false, '2030-01-05'::date),
            ('00000000-0000-0000-0000-0000000000a1'::uuid, true, '2030-01-12'::date), ('00000000-0000-0000-0000-0000000000b1'::uuid, true, '2030-01-12'::date) $$,
  'everyone''s records from that day on move, the earlier ones stay'
);
select results_eq(
  $$ select user_id, offset_minutes from public.reminders where item_id = pg_temp.id('new') order by user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, 10), ('00000000-0000-0000-0000-0000000000b1'::uuid, 45) $$,
  'everyone keeps their reminders'
);
select is((select item_id from public.reactions where occurrence_date = '2030-01-12'), pg_temp.id('new'), 'kudos follow their day');
select is((select item_id from public.invites where token_hash = repeat('e', 64)), pg_temp.id('new'), 'the open invite leads to the part that goes on');
select is(
  (select count(*)::int from public.audit_log where user_id = '00000000-0000-0000-0000-0000000000a1'
     and coalesce(after, before) ->> 'user_id' <> '00000000-0000-0000-0000-0000000000a1'),
  0, 'the owner''s history holds nobody else''s rows'
);

-- Between the split and the undo: beto changes a record and adds another, ana adds one too, dani joins,
-- caro is removed, elsa joins the earlier part.
insert into public.item_members (item_id, user_id, role, joined_at)
  values (pg_temp.id('old'), '00000000-0000-0000-0000-0000000000e1', 'member', now() + interval '1 minute');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.set_entry(pg_temp.id('new'), '2030-01-12', 'skipped', 'cambiada');
select public.set_entry(pg_temp.id('new'), '2030-01-13', 'done');
select throws_ok(
  $$ select private.carry_split(pg_temp.id('old'), pg_temp.id('new'), '2030-01-01') $$,
  'P0002', null, 'only the owner of both parts moves rows between them'
);
select throws_ok(
  $$ select public.undo((select action from ids where k = 'new')) $$,
  'P0002', null, 'and a member cannot undo the split'
);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select is(public.accept_invite(repeat('e', 64)) ->> 'kind', 'item', 'the invite still works');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.set_entry(pg_temp.id('new'), '2030-01-14', 'done');
delete from public.item_members where item_id = pg_temp.id('new') and user_id = '00000000-0000-0000-0000-0000000000c1';
select lives_ok($$ select public.undo((select action from ids where k = 'new')) $$, 'the owner undoes the split');
reset role;
select is((select count(*)::int from public.items where id = pg_temp.id('new')), 0, 'the new part is gone');
select is((select title || ' ' || coalesce(series_end::text, 'open') from public.items where id = pg_temp.id('old')), 'Gym open', 'the series is whole again');
select results_eq(
  $$ select user_id, role from public.item_members where item_id = pg_temp.id('old') order by user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, 'owner'::text), ('00000000-0000-0000-0000-0000000000b1'::uuid, 'member'::text),
            ('00000000-0000-0000-0000-0000000000d1'::uuid, 'member'::text), ('00000000-0000-0000-0000-0000000000e1'::uuid, 'member'::text) $$,
  'with who is in it now: dani and elsa joined, caro stays out'
);
select results_eq(
  $$ select user_id, occurrence_date, status, note from public.entries where item_id = pg_temp.id('old') order by occurrence_date, user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, '2030-01-05'::date, 'done'::text, null::text), ('00000000-0000-0000-0000-0000000000b1'::uuid, '2030-01-05'::date, 'done'::text, null::text),
            ('00000000-0000-0000-0000-0000000000a1'::uuid, '2030-01-12'::date, 'done'::text, null::text), ('00000000-0000-0000-0000-0000000000b1'::uuid, '2030-01-12'::date, 'skipped'::text, 'cambiada'::text),
            ('00000000-0000-0000-0000-0000000000b1'::uuid, '2030-01-13'::date, 'done'::text, null::text),
            ('00000000-0000-0000-0000-0000000000a1'::uuid, '2030-01-14'::date, 'done'::text, null::text) $$,
  'and everything everyone recorded, as they left it'
);
select results_eq(
  $$ select user_id, offset_minutes from public.reminders where item_id = pg_temp.id('old') order by user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, 10), ('00000000-0000-0000-0000-0000000000b1'::uuid, 45) $$,
  'reminders too'
);
select is((select item_id from public.reactions where occurrence_date = '2030-01-12'), pg_temp.id('old'), 'and kudos');
select is((select item_id from public.invites where token_hash = repeat('e', 64)), pg_temp.id('old'), 'and the invite');

-- ------------------------------------------------- in and out of a series
-- "Correr" is split ahead of time (both parts go on), "Leer" in the past (its first part is over).
create temp view who as
  select i.k, p.username::text from public.item_members m join ids i on i.id = m.item_id join public.profiles p on p.id = m.user_id
  where m.role = 'member' and i.k in ('run', 'run2', 'read', 'read2');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'run', (public.create_item(jsonb_build_object('kind', 'habit', 'title', 'Correr',
  'dtstart', current_date - 10, 'rrule', 'FREQ=DAILY', 'visibility', 'members')) #>> '{item,id}')::uuid;
insert into ids select 'read', (public.create_item(jsonb_build_object('kind', 'habit', 'title', 'Leer',
  'dtstart', current_date - 10, 'rrule', 'FREQ=DAILY', 'visibility', 'members')) #>> '{item,id}')::uuid;
insert into ids select 'run2', (r #>> '{item,id}')::uuid, (r ->> 'action_id')::bigint
  from (select public.update_item(pg_temp.id('run'), '{"title": "Correr más"}', 'following', current_date + 5) as r) s;
insert into ids select 'read2', (r #>> '{item,id}')::uuid, (r ->> 'action_id')::bigint
  from (select public.update_item(pg_temp.id('read'), '{"title": "Leer más"}', 'following', current_date - 3) as r) s;
insert into public.invites (kind, item_id, token_hash, max_uses) values
  ('item', pg_temp.id('run2'), repeat('1', 64), 10), ('item', pg_temp.id('item'), repeat('2', 64), 10);
select public.share_item(pg_temp.id('run'), '00000000-0000-0000-0000-0000000000b1');
select public.share_item(pg_temp.id('read2'), '00000000-0000-0000-0000-0000000000b1');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.accept_invite(repeat('1', 64));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.accept_invite(repeat('1', 64));
reset role;
select results_eq(
  $$ select k, username from who order by 1, 2 $$,
  $$ values ('read2', 'zz_beto'), ('run', 'zz_beto'), ('run', 'zz_caro'), ('run', 'zz_dani'),
            ('run2', 'zz_beto'), ('run2', 'zz_caro'), ('run2', 'zz_dani') $$,
  'joining means every part still going on, by link or added by the owner'
);

insert into public.reminders (item_id, user_id, offset_minutes) values
  (pg_temp.id('run'), '00000000-0000-0000-0000-0000000000b1', 5), (pg_temp.id('run2'), '00000000-0000-0000-0000-0000000000b1', 5), (pg_temp.id('run2'), '00000000-0000-0000-0000-0000000000d1', 15);
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.reminders (item_id, user_id, offset_minutes) values (pg_temp.id('run2'), '00000000-0000-0000-0000-0000000000a1', 20);
delete from public.item_members where item_id = pg_temp.id('run') and user_id = '00000000-0000-0000-0000-0000000000b1';
reset role;
select is((select string_agg(k, ',') from who where username = 'zz_beto'), 'read2', 'taken out of one part is out of all, and only of that series');
select is(
  (select count(*)::int from public.reminders where user_id = '00000000-0000-0000-0000-0000000000b1' and item_id in (pg_temp.id('run'), pg_temp.id('run2'))),
  0, 'with no reminders of any'
);
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$ select public.accept_invite(repeat('1', 64)) $$,
  'P0002', 'invite_invalid', 'nor comes back with the link that was open'
);
select is(public.accept_invite(repeat('2', 64)) ->> 'item_id', pg_temp.id('item')::text, 'the links of other items still work');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.invites (kind, item_id, token_hash) values ('item', pg_temp.id('run2'), repeat('3', 64));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
delete from public.item_members where item_id = pg_temp.id('run2') and user_id = '00000000-0000-0000-0000-0000000000c1';
reset role;
select is((select count(*)::int from who where username = 'zz_caro'), 0, 'leaving one part is leaving all');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select lives_ok($$ select public.accept_invite(repeat('3', 64)) $$, 'who left on their own can come back by link');
reset role;
select is((select count(*)::int from who where username = 'zz_caro'), 2, 'to all of it');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.block_user('00000000-0000-0000-0000-0000000000c1');
reset role;
select is((select count(*)::int from who where username = 'zz_caro'), 0, 'blocking takes out of all of it too');

set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
update ids set action = (public.undo(action) ->> 'action_id')::bigint where k in ('run2', 'read2');
reset role;
select results_eq(
  $$ select k, username from who order by 1, 2 $$,
  $$ values ('read', 'zz_beto'), ('run', 'zz_dani') $$,
  'undoing the split brings back nobody who was taken out'
);
select results_eq(
  $$ select user_id, offset_minutes from public.reminders where item_id = pg_temp.id('run') order by user_id $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1'::uuid, 20), ('00000000-0000-0000-0000-0000000000d1'::uuid, 15) $$,
  'and keeps the reminders added since then'
);
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ select public.undo((select action from ids where k = 'run2')) $$,
  'P0001', 'action_superseded', 'undoing that would split it again without the others: refused'
);
insert into ids select 'solo', (public.create_item('{"kind": "habit", "title": "Sola", "dtstart": "2030-01-01", "rrule": "FREQ=DAILY"}') #>> '{item,id}')::uuid;
insert into ids select 'solo2', (r #>> '{item,id}')::uuid, (r ->> 'action_id')::bigint
  from (select public.update_item(pg_temp.id('solo'), '{"title": "Sola v2"}', 'following', '2030-01-10') as r) s;
update ids set action = (public.undo(action) ->> 'action_id')::bigint where k = 'solo2';
select lives_ok($$ select public.undo((select action from ids where k = 'solo2')) $$, 'on a series of one''s own it still works');
select is(
  (select string_agg(title || ' ' || coalesce(series_end::text, 'open'), ', ' order by dtstart) from public.items where id in (pg_temp.id('solo'), pg_temp.id('solo2'))),
  'Sola 2030-01-09, Sola v2 open', 'and both parts are back'
);
reset role;

-- A private item opens up when someone joins: undoing an older edit must not close it again.
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'closed', (public.create_item('{"kind": "habit", "title": "Privada", "dtstart": "2030-01-01", "rrule": "FREQ=DAILY"}') #>> '{item,id}')::uuid;
insert into public.invites (kind, item_id, token_hash) values ('item', pg_temp.id('closed'), repeat('4', 64));
update ids set action = (public.update_item(pg_temp.id('closed'), '{"title": "Privada v2"}') ->> 'action_id')::bigint where k = 'closed';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.accept_invite(repeat('4', 64));
select is(
  (select count(*)::int from public.audit_log where row_id = pg_temp.id('closed')),
  0, 'who joins gets nothing of the item in their history'
);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.undo((select action from ids where k = 'closed'));
select is(
  (select title || ' ' || visibility from public.items where id = pg_temp.id('closed')),
  'Privada members', 'and the owner undoes an older edit without closing it'
);
reset role;

-- ------------------------------------------ someone else's item as a "part"
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'hers', (public.create_item('{"kind": "event", "title": "De Ana", "all_day": true, "dtstart": "2030-02-10"}') #>> '{item,id}')::uuid;
insert into public.invites (kind, item_id, token_hash, max_uses) values ('item', pg_temp.id('hers'), repeat('5', 64), 10);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.accept_invite(repeat('5', 64));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
insert into ids select 'mine', (public.create_item('{"kind": "event", "title": "De Elsa", "all_day": true, "dtstart": "2030-02-10"}') #>> '{item,id}')::uuid;
insert into public.invites (kind, item_id, token_hash, max_uses) values ('item', pg_temp.id('mine'), repeat('6', 64), 10);
select throws_ok(
  $$ update public.items set split_from = pg_temp.id('hers') where id = pg_temp.id('mine') $$,
  '42501', null, 'an item can''t be made a part of someone else''s'
);
reset role;
-- One made so before that rule.
update public.items set split_from = pg_temp.id('hers') where id = pg_temp.id('mine');
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.accept_invite(repeat('6', 64));
select is(
  (select string_agg(title, ', ') from public.items where id in (pg_temp.id('hers'), pg_temp.id('mine'))),
  'De Elsa', 'who joins one doesn''t get into the other'
);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.accept_invite(repeat('6', 64));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
delete from public.item_members where item_id = pg_temp.id('mine') and user_id = '00000000-0000-0000-0000-0000000000b1';
reset role;
select results_eq(
  $$ select m.item_id, i.revoked_at is null from public.item_members m join public.invites i on i.token_hash = repeat('5', 64)
     where m.user_id = '00000000-0000-0000-0000-0000000000b1' and m.item_id in (pg_temp.id('hers'), pg_temp.id('mine')) $$,
  $$ values (pg_temp.id('hers'), true) $$,
  'and taking someone out of one leaves the other and its links alone'
);

-- ------------------------------------------------------------- friend links
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into public.invites (kind, token_hash, max_uses) values ('friend', repeat('7', 64), 10);
select public.send_friend_request('zz_dani');
select public.remove_friend('00000000-0000-0000-0000-0000000000d1');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select lives_ok($$ select public.accept_invite(repeat('7', 64)) $$, 'taking back a request leaves the friend links working');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.remove_friend('00000000-0000-0000-0000-0000000000e1');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select throws_ok(
  $$ select public.accept_invite(repeat('7', 64)) $$,
  'P0002', 'invite_invalid', 'a removed friend can''t come back with the old one'
);

-- -------------------------------------------- undoing what others are part of
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'both', (r #>> '{item,id}')::uuid, (r ->> 'action_id')::bigint
from public.create_item('{"kind": "habit", "title": "Juntas", "dtstart": "2030-01-01", "rrule": "FREQ=DAILY", "visibility": "members"}') r;
insert into public.invites (kind, item_id, token_hash) values ('item', pg_temp.id('both'), repeat('8', 64));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.accept_invite(repeat('8', 64));
select public.set_entry(pg_temp.id('both'), '2030-01-12', 'done');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ select public.undo((select action from ids where k = 'both')) $$,
  'P0001', 'action_superseded', 'the creation of an item others are in can''t be undone'
);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
insert into ids select 'skipped', null, (public.set_entry(pg_temp.id('both'), '2030-01-12', 'skipped') ->> 'action_id')::bigint;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'both2', (public.update_item(pg_temp.id('both'), '{"title": "Juntas v2"}', 'following', '2030-01-10') #>> '{item,id}')::uuid;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.undo((select action from ids where k = 'skipped'));
select results_eq(
  $$ select item_id, status from public.entries where item_id in (pg_temp.id('both'), pg_temp.id('both2')) $$,
  $$ values (pg_temp.id('both2'), 'done') $$,
  'undoing a record moved by a split brings back its state, not its old part'
);
delete from public.item_members where item_id = pg_temp.id('both') and user_id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'left', (r #>> '{item,id}')::uuid, (r ->> 'action_id')::bigint
from public.create_item('{"kind": "habit", "title": "Dejada", "dtstart": "2030-01-01", "rrule": "FREQ=DAILY", "visibility": "members"}') r;
insert into public.invites (kind, item_id, token_hash) values ('item', pg_temp.id('left'), repeat('9', 64));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select public.accept_invite(repeat('9', 64));
select public.set_entry(pg_temp.id('left'), '2030-01-02', 'done');
delete from public.item_members where item_id = pg_temp.id('left') and user_id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ select public.undo((select action from ids where k = 'left')) $$,
  'P0001', 'action_superseded', 'nor when they left and what they recorded is still there'
);

-- A split undone and done again: what was changed in its days stays with the part they are in.
insert into ids select 'days', (public.create_item('{"kind": "habit", "title": "Días", "dtstart": "2030-01-01", "rrule": "FREQ=DAILY"}') #>> '{item,id}')::uuid;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.set_entry(pg_temp.id('days'), '2030-01-14', 'done');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.item_exceptions (item_id, occurrence_date, cancelled) values (pg_temp.id('days'), '2030-01-15', true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'days2', (r #>> '{item,id}')::uuid, (r ->> 'action_id')::bigint
from public.update_item(pg_temp.id('days'), '{"title": "Días v2"}', 'following', '2030-01-10') r;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into public.item_exceptions (item_id, occurrence_date, cancelled) values (pg_temp.id('days2'), '2030-01-16', true);
insert into public.reminders (item_id, user_id, offset_minutes) values (pg_temp.id('days2'), '00000000-0000-0000-0000-0000000000a1', 30);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'undone', null, (public.undo((select action from ids where k = 'days2')) ->> 'action_id')::bigint;
select results_eq(
  $$ select occurrence_date from public.item_exceptions where item_id = pg_temp.id('days') order by 1 $$,
  $$ values ('2030-01-15'::date), ('2030-01-16'::date) $$,
  'undoing a split keeps the days cancelled before and after it'
);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.undo((select action from ids where k = 'undone')) $$, 'and the split can be done again');
select results_eq(
  $$ select occurrence_date, item_id from public.item_exceptions where item_id in (pg_temp.id('days'), pg_temp.id('days2'))
     union all select occurrence_date, item_id from public.entries where item_id in (pg_temp.id('days'), pg_temp.id('days2')) order by 1 $$,
  $$ values ('2030-01-14'::date, pg_temp.id('days2')), ('2030-01-15'::date, pg_temp.id('days2')), ('2030-01-16'::date, pg_temp.id('days2')) $$,
  'with its days and records in the new part'
);
select results_eq(
  $$ select r.item_id, i.split_from from public.reminders r join public.items i on i.id = r.item_id where i.id in (pg_temp.id('days'), pg_temp.id('days2')) $$,
  $$ values (pg_temp.id('days2'), pg_temp.id('days')) $$,
  'its reminder too, and the part still knows where it comes from'
);

-- Both parts deleted in one go, as the Data API allows.
select set_config('app.action_id', '-90', true);
delete from public.items where id in (pg_temp.id('days'), pg_temp.id('days2'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$ insert into ids select 'back', null, (public.undo(-90) ->> 'action_id')::bigint $$, 'two parts deleted together come back together');
select is((select split_from from public.items where id = pg_temp.id('days2')), pg_temp.id('days'), 'still as one series');
select results_eq(
  $$ select occurrence_date, item_id from public.item_exceptions where item_id in (pg_temp.id('days'), pg_temp.id('days2'))
     union all select occurrence_date, item_id from public.entries where item_id in (pg_temp.id('days'), pg_temp.id('days2')) order by 1 $$,
  $$ values ('2030-01-14'::date, pg_temp.id('days2')), ('2030-01-15'::date, pg_temp.id('days2')), ('2030-01-16'::date, pg_temp.id('days2')) $$,
  'with its days and records'
);
select is((select item_id from public.reminders where offset_minutes = 30), pg_temp.id('days2'), 'and its reminder');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.undo((select action from ids where k = 'back'));
select is((select count(*)::int from public.items where id in (pg_temp.id('days'), pg_temp.id('days2'))), 0, 'and doing it again deletes both');
reset role;

-- -------------------------------------------------------- deleting accounts
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select lives_ok($$ select public.delete_account() $$, 'a member of a shared item can delete their account');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.items where id = pg_temp.id('old')), 1, 'the item stays with its owner');
select lives_ok($$ select public.delete_account() $$, 'and so can the owner');
reset role;
select is(
  (select count(*)::int from public.audit_log where user_id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')
     or coalesce(after, before) ->> 'user_id' in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')),
  0, 'leaving no trace in anyone''s history'
);

-- ----------------------------------------------------------- notifications
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.save_web_push('https://push.test/one', '{"p256dh": "k", "auth": "s"}', 'Chrome');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select throws_ok(
  $$ select public.save_web_push('https://push.test/one', '{"p256dh": "k", "auth": "other"}', 'Chrome') $$,
  '42501', 'endpoint_in_use', 'an address alone doesn''t take over someone''s browser'
);
select lives_ok(
  $$ select public.save_web_push('https://push.test/one', '{"p256dh": "k", "auth": "s"}', 'Chrome') $$,
  'signing in on a shared browser does'
);
select is((select count(*)::int from public.push_subscriptions), 1, 'now it is the new person''s');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.push_subscriptions), 0, 'and nobody else''s');
reset role;
insert into public.push_subscriptions (user_id, kind, endpoint, keys, created_at)
select '00000000-0000-0000-0000-0000000000c1', 'webpush', 'https://push.test/c' || n, '{}', now() - make_interval(mins => 100 - n)
from generate_series(1, 25) n;
select results_eq(
  $$ select count(*)::int, bool_or(endpoint = 'https://push.test/c25'), bool_or(endpoint = 'https://push.test/c5')
     from public.push_subscriptions where user_id = '00000000-0000-0000-0000-0000000000c1' $$,
  $$ values (20, true, false) $$,
  'a person keeps their 20 newest devices'
);

-- ----------------------------------------------------------- connected AIs
select ok(
  (select 'pgrst.db_pre_request=private.check_request' = any (rolconfig) from pg_roles where rolname = 'authenticator'),
  'the Data API runs the check before every request'
);
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select lives_ok($$ select private.check_request() $$, 'signed out passes');
reset role;
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select lives_ok($$ select private.check_request() $$, 'a session of the app passes');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', '00000000-0000-0000-0000-0000000000c1/a.webp') $$,
  'and changes its avatar'
);
select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated", "client_id": "0b1f"}', true);
select throws_ok($$ select private.check_request() $$, '42501', 'app_session_required', 'a connected AI''s token doesn''t');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', '00000000-0000-0000-0000-0000000000c1/b.webp') $$,
  '42501', null, 'nor changes it'
);

select * from finish();
rollback;
