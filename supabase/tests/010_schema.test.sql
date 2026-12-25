-- Schema-wide guarantees: RLS everywhere, anon gets nothing, ids are uuid v7,
-- every auth user gets a profile.
begin;
select plan(8);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'every public table has RLS enabled'
);

select is(
  (select count(*)::int
   from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public'),
  0,
  'anon has no table privileges in public'
);

select is(
  (select array_agg(p.oid::regprocedure::text order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')),
  array['private.check_request()', 'private.is_app_session()'],
  'anon can only execute the check that runs before its own requests'
);

select is(
  (select count(*)::int
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prokind = 'f'
     and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')),
  0,
  'every function pins search_path'
);

select is(substr(private.uuid_v7()::text, 15, 1), '7', 'uuid_v7 sets version 7');
select ok(
  abs(('x' || lpad(substr(replace(private.uuid_v7()::text, '-', ''), 1, 12), 16, '0'))::bit(64)::bigint
      - (extract(epoch from clock_timestamp()) * 1000)::bigint) < 5000,
  'uuid_v7 starts with the current unix ms timestamp'
);

insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000000a1', 'schema@test.local',
        '{"full_name": "Schema Test", "timezone": "Europe/Madrid", "locale": "en"}');

select results_eq(
  $$ select display_name, timezone, locale from public.profiles where id = '00000000-0000-0000-0000-0000000000a1' $$,
  $$ values ('Schema Test'::text, 'Europe/Madrid'::text, 'en'::text) $$,
  'signup creates the profile with metadata in the same transaction'
);

insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000000a2', 'bad@test.local', '{"timezone": "Mars/Olympus"}');
select is(
  (select timezone from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'),
  'America/Argentina/Buenos_Aires',
  'invalid timezone in metadata falls back to the default'
);

select * from finish();
rollback;
