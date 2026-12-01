-- F3: avatars bucket RLS, username availability and account deletion.
begin;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@test.local');
update public.profiles set username = 'ana_test' where id = '00000000-0000-0000-0000-00000000000a';

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';

select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', '00000000-0000-0000-0000-00000000000b/avatar.webp', '00000000-0000-0000-0000-00000000000b') $$,
  'a user can upload into their own avatar folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', '00000000-0000-0000-0000-00000000000a/avatar.webp', '00000000-0000-0000-0000-00000000000b') $$,
  '42501', null,
  'a user cannot upload into someone else''s folder'
);
select throws_ok(
  $$ update public.profiles set avatar_path = '00000000-0000-0000-0000-00000000000a/avatar.webp'
     where id = '00000000-0000-0000-0000-00000000000b' $$,
  '23514', null,
  'avatar_path cannot point at another user''s file'
);

select is(public.username_available('ana_test'), false, 'taken username is not available');
select is(public.username_available('ANA_TEST'), false, 'usernames are case-insensitive');
select is(public.username_available('beto_99'), true, 'free username is available');
select is(public.username_available('no spaces'), false, 'invalid username is not available');

select public.create_item('{"kind": "task", "title": "Borrar", "dtstart": "2026-01-01"}');
select public.delete_account();

reset role;
select is(
  (select count(*)::int from auth.users where id = '00000000-0000-0000-0000-00000000000b'), 0,
  'delete_account removes the auth user'
);
select results_eq(
  $$ select (select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
            (select count(*)::int from public.items where user_id = '00000000-0000-0000-0000-00000000000b'),
            (select count(*)::int from public.audit_log where user_id = '00000000-0000-0000-0000-00000000000b') $$,
  $$ values (0, 0, 0) $$,
  'profile, data and audit trail are gone'
);

select * from finish();
rollback;
