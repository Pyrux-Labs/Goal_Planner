-- Local development seed (runs on `pnpm db:reset`). Never applied to cloud
-- projects. Two users, password "password123":
--   gino@dev.local  (America/Argentina/Buenos_Aires)
--   ana@dev.local   (Europe/Madrid)

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values
  ('00000000-0000-0000-0000-000000000000', '0193a000-0000-7000-8000-000000000001', 'authenticated', 'authenticated',
   'gino@dev.local', extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider": "email", "providers": ["email"]}', '{"full_name": "Gino Dev", "timezone": "America/Argentina/Buenos_Aires", "locale": "es"}',
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '0193a000-0000-7000-8000-000000000002', 'authenticated', 'authenticated',
   'ana@dev.local', extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider": "email", "providers": ["email"]}', '{"full_name": "Ana Dev", "timezone": "Europe/Madrid", "locale": "en"}',
   now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
from auth.users
where email in ('gino@dev.local', 'ana@dev.local');

update public.profiles set username = 'gino' where id = '0193a000-0000-7000-8000-000000000001';
update public.profiles set username = 'ana' where id = '0193a000-0000-7000-8000-000000000002';

-- Gino's real-life flows (see docs/PLAN-v2.md "Verificación global"), created
-- through the domain functions as Gino so defaults and audit apply.
set role authenticated;
set request.jwt.claims = '{"sub": "0193a000-0000-7000-8000-000000000001", "role": "authenticated"}';

select public.create_item(jsonb_build_object(
  'kind', 'event', 'title', 'Turno médico', 'all_day', false,
  'dtstart', (current_date + 3) + time '10:30', 'duration_minutes', 30,
  'location', 'Hospital Italiano, Rosario'
));
select public.create_item(jsonb_build_object(
  'kind', 'event', 'title', 'Recital', 'all_day', false,
  'dtstart', (current_date + 10) + time '21:00', 'duration_minutes', 180
));
select public.create_item(jsonb_build_object(
  'kind', 'task', 'title', 'Inyección', 'all_day', false,
  'dtstart', (current_date - 14) + time '09:00', 'rrule', 'FREQ=WEEKLY;COUNT=9',
  'series_end', (current_date - 14) + 56
));
select public.create_item(jsonb_build_object(
  'kind', 'habit', 'title', 'Gym', 'dtstart', date_trunc('week', current_date)::date - 28,
  'rrule', 'FREQ=WEEKLY;BYDAY=MO,WE,FR'
));
select public.create_item(jsonb_build_object(
  'kind', 'habit', 'title', 'Peso', 'dtstart', current_date - 30, 'rrule', 'FREQ=DAILY',
  'measure', 'value', 'unit', 'kg', 'daily_target', 85, 'target_op', 'lte'
));
select public.create_goal(jsonb_build_object(
  'title', 'Bajar a 85 kg', 'start_date', current_date - 30, 'end_date', current_date + 150,
  'metric_item_id', (select id from public.items where title = 'Peso'), 'target_value', 85, 'direction', 'decrease'
));
update public.items set goal_id = (select id from public.goals where title = 'Bajar a 85 kg')
where title in ('Peso', 'Gym');

select public.log_value((select id from public.items where title = 'Peso'), current_date - d, 92 - (30 - d) * 0.15)
from generate_series(1, 30, 3) d;
select public.complete_item((select id from public.items where title = 'Gym'), g::date, true)
from generate_series(date_trunc('week', current_date)::date - 28, current_date - 1, interval '1 day') g
where extract(isodow from g) in (1, 3, 5) and extract(day from g)::int % 4 <> 0;

reset role;
reset request.jwt.claims;
