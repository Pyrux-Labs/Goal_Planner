-- F8: api_call acts as the user (RLS on), records the actor, enforces read-only;
-- rate limit buckets; token and connection creation.
begin;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@test.local');

-- Beto's item, created as Beto.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select public.create_item('{"kind": "task", "title": "De Beto", "dtstart": "2030-01-01"}');
select throws_ok(
  $$ select public.api_call('00000000-0000-0000-0000-00000000000a', 'token', 't1', 'read_write', 'list_goals') $$,
  '42501', null, 'a session cannot call api_call'
);
select lives_ok(
  $$ select public.create_personal_token('Claude', 'read', repeat('c', 64), 'gp_abcd') $$,
  'a user creates a personal token'
);
select lives_ok(
  $$ select public.upsert_ai_connection('client-1', 'ChatGPT', 'read_write') $$,
  'a user approves an AI client'
);
reset role;

set local role service_role;
create temp table t_create on commit drop as
  select public.api_call('00000000-0000-0000-0000-00000000000a', 'token', 'tok-1', 'read_write', 'create_item',
    '{"item": {"kind": "task", "title": "Desde la API", "dtstart": "2030-01-02"}}', 'idem-key-1') as r;
reset role;

select is(
  (select user_id from public.items where title = 'Desde la API'), '00000000-0000-0000-0000-00000000000a'::uuid,
  'api_call writes as the given user'
);
select results_eq(
  $$ select actor_kind, actor_id, idempotency_key from public.audit_log
     where action_id = (select (r ->> 'action_id')::bigint from t_create) $$,
  $$ values ('token'::text, 'tok-1'::text, 'idem-key-1'::text) $$,
  'the audit log records the token and idempotency key'
);

set local role service_role;
select is(
  public.api_call('00000000-0000-0000-0000-00000000000a', 'token', 'tok-1', 'read', 'get_item',
    jsonb_build_object('id', (select id from public.items where title = 'De Beto'))),
  null, 'RLS hides other users'' items from api_call'
);
reset role;
set local role service_role;
select throws_ok(
  format($$ select public.api_call('00000000-0000-0000-0000-00000000000a', 'token', 'tok-1', 'read_write', 'delete_item', '{"id": "%s"}') $$,
    (select id from public.items where title = 'De Beto')),
  'P0002', null, 'and it cannot change them'
);
reset role;
set local role service_role;
select throws_ok(
  $$ select public.api_call('00000000-0000-0000-0000-00000000000a', 'token', 'tok-1', 'read', 'create_item',
       '{"item": {"kind": "task", "title": "No", "dtstart": "2030-01-02"}}') $$,
  '42501', null, 'a read-only caller cannot write'
);
reset role;
set local role service_role;
select is(
  jsonb_array_length(public.api_call('00000000-0000-0000-0000-00000000000a', 'token', 'tok-1', 'read', 'search', '{"query": "api"}') -> 'items'),
  1, 'search finds the user''s own items only'
);
reset role;
set local role service_role;
select throws_ok(
  $$ select public.api_call('00000000-0000-0000-0000-00000000000a', 'token', 'tok-1', 'read_write', 'drop_everything') $$,
  '22023', null, 'unknown functions are rejected'
);
reset role;
set local role service_role;
select is(public.rate_limit_take('test', 2, 60), 1, 'a bucket starts full');
select is(public.rate_limit_take('test', 2, 60), 0, 'and drains');
select is(public.rate_limit_take('test', 2, 60), -1, 'an empty bucket refuses');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select is(
  (select count(*)::int from public.connection_history('tok-1')), 1,
  'the user sees what that connection did'
);

select * from finish();
rollback;
