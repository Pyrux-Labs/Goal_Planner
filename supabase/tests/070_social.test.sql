-- F9: friends, blocks, invites, shared items, feed, kudos, social pushes.
-- One test per visibility case: friend, not a friend, blocked, ex member.
begin;
select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'beto@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'caro@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'dani@test.local');
update public.profiles set username = 'zz_ana' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set username = 'zz_beto' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set username = 'zz_caro' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set username = 'zz_dani' where id = '00000000-0000-0000-0000-0000000000d1';

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

-- ----------------------------------------------------------- friendship
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select results_eq(
  $$ select username, relation from public.search_profiles('zz_bet') $$,
  $$ values ('zz_beto'::text, 'none'::text) $$,
  'search finds people by username prefix'
);
select is((select count(*)::int from public.search_profiles('z_bet')), 0, 'an underscore is a letter like any other');
select is(public.send_friend_request('zz_beto'), 'requested', 'ana asks beto');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select is((select relation from public.list_friends() where username = 'zz_ana'), 'incoming', 'beto sees the request');
select is(public.send_friend_request('zz_ana'), 'accepted', 'asking back accepts it');

-- Beto: a habit his friends can see, and a private one.
select public.create_item('{"kind": "habit", "title": "Gym", "dtstart": "2020-01-01", "rrule": "FREQ=DAILY", "visibility": "friends"}');
select public.create_item('{"kind": "habit", "title": "Diario", "dtstart": "2020-01-01", "rrule": "FREQ=DAILY", "visibility": "private"}');
select public.set_entry((select id from public.items where title = 'Gym'), current_date, 'done');
select public.set_entry((select id from public.items where title = 'Diario'), current_date, 'done');
reset role;
create temp table gym as select id from public.items where title = 'Gym' and user_id = '00000000-0000-0000-0000-0000000000b1';
grant select on gym to authenticated;
set local role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select results_eq(
  $$ select item_title, username from public.friend_feed() $$,
  $$ values ('Gym'::text, 'zz_beto'::text) $$,
  'a friend sees items shared with friends, never private ones'
);
select results_eq(
  $$ select jsonb_path_query_array(public.profile_card('zz_beto'), '$.items[*].title') $$,
  $$ values ('["Gym"]'::jsonb) $$,
  'a friend sees the profile''s friends items'
);
select lives_ok(
  $$ insert into public.reactions (to_user_id, item_id, occurrence_date)
     values ('00000000-0000-0000-0000-0000000000b1', (select item_id from public.friend_feed() limit 1), current_date) $$,
  'a friend can give kudos'
);
select throws_ok(
  $$ insert into public.reactions (to_user_id, item_id, occurrence_date)
     values ('00000000-0000-0000-0000-0000000000a1', (select item_id from public.friend_feed() limit 1), current_date) $$,
  '42501', null, 'but not to themselves'
);

-- ------------------------------------------------------------ not a friend
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.friend_feed()), 0, 'a stranger''s feed shows nothing');
select is(public.profile_card('zz_beto') -> 'items', '[]'::jsonb, 'a stranger sees no items on the profile');
select is(public.profile_card('zz_beto') ->> 'relation', 'none', 'and no relation');
select throws_ok(
  $$ insert into public.reactions (to_user_id, item_id, occurrence_date)
     values ('00000000-0000-0000-0000-0000000000b1',
       (select id from pg_temp.gym), current_date) $$,
  '42501', null, 'a stranger cannot give kudos'
);

-- ------------------------------------------------------------------ blocked
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select lives_ok($$ select public.block_user('00000000-0000-0000-0000-0000000000a1') $$, 'beto blocks ana');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.search_profiles('zz_beto')), 0, 'blocked: hidden from search');
select throws_ok($$ select public.profile_card('zz_beto') $$, 'P0002', null, 'blocked: the profile looks missing');
select is((select count(*)::int from public.friend_feed()), 0, 'blocked: gone from the feed');
select is((select count(*)::int from public.list_friends()), 0, 'blocked: the friendship is gone');
select is((select count(*)::int from public.reactions), 0, 'blocked: kudos are gone');
select throws_ok($$ select public.send_friend_request('zz_beto') $$, 'P0002', null, 'blocked: cannot ask again');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.search_profiles('zz_ana')), 0, 'blocking hides both ways');

-- ----------------------------------------------------- invites and sharing
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into public.invites (kind, token_hash) values ('friend', repeat('f', 64));
select public.create_item('{"kind": "habit", "title": "Correr", "dtstart": "2020-01-01", "rrule": "FREQ=DAILY"}');
select throws_ok(
  $$ insert into public.item_members (item_id, user_id) values
     ((select id from public.items where title = 'Correr'), '00000000-0000-0000-0000-0000000000d1') $$,
  '42501', null, 'members are only added through share_item / invites'
);
select throws_ok(
  $$ select public.share_item((select id from public.items where title = 'Correr'), '00000000-0000-0000-0000-0000000000d1') $$,
  '42501', null, 'only friends can be added'
);

select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select is(public.accept_invite(repeat('f', 64)) ->> 'kind', 'friend', 'an invite link makes friends');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.share_item((select id from public.items where title = 'Correr'), '00000000-0000-0000-0000-0000000000d1');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.set_entry((select id from public.items where title = 'Correr'), current_date, 'done');
reset role;
select results_eq(
  $$ select r.username::text, a.username::text from public.social_pushes s
     join public.profiles r on r.id = s.recipient_id join public.profiles a on a.id = s.actor_id $$,
  $$ values ('zz_caro'::text, 'zz_dani'::text) $$,
  'a member''s check queues one push for the others'
);

-- ---------------------------------------------------------------- ex member
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
delete from public.item_members where user_id = '00000000-0000-0000-0000-0000000000d1';
select is((select count(*)::int from public.items where title = 'Correr'), 0, 'an ex member no longer sees the item');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.set_entry((select id from public.items where title = 'Correr'), current_date, 'done');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from public.friend_feed() where item_title = 'Correr'), 0, 'nor its activity in the feed');

select * from finish();
rollback;
