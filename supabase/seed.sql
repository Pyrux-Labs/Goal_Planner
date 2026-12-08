-- Local development seed (runs on `pnpm db:reset`). Never applied to cloud
-- projects. Password "password123" for everyone:
--   gino@dev.local  (America/Argentina/Buenos_Aires, es) — Spanish screenshots
--   demo@dev.local  (America/New_York, en)              — English screenshots
--   ana@dev.local   (Europe/Madrid, en)                 — a friend for social flows

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values
  ('00000000-0000-0000-0000-000000000000', '0193a000-0000-7000-8000-000000000001', 'authenticated', 'authenticated',
   'gino@dev.local', extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider": "email", "providers": ["email"]}', '{"full_name": "Gino", "timezone": "America/Argentina/Buenos_Aires", "locale": "es"}',
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '0193a000-0000-7000-8000-000000000002', 'authenticated', 'authenticated',
   'ana@dev.local', extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider": "email", "providers": ["email"]}', '{"full_name": "Ana", "timezone": "Europe/Madrid", "locale": "en"}',
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '0193a000-0000-7000-8000-000000000003', 'authenticated', 'authenticated',
   'demo@dev.local', extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider": "email", "providers": ["email"]}', '{"full_name": "Sam", "timezone": "America/New_York", "locale": "en"}',
   now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
from auth.users
where email in ('gino@dev.local', 'ana@dev.local', 'demo@dev.local');

update public.profiles set username = 'gino', onboarded_at = now() where id = '0193a000-0000-7000-8000-000000000001';
update public.profiles set username = 'ana', onboarded_at = now() where id = '0193a000-0000-7000-8000-000000000002';
update public.profiles set username = 'sam', onboarded_at = now() where id = '0193a000-0000-7000-8000-000000000003';

-- A year with three goals, created through the domain functions as each user
-- so defaults and audit apply. History: habits done most days of the last
-- ten weeks (a few gaps, so streaks and the year sky look real).
create function pg_temp.seed_year(
  p_user uuid,
  p_goals jsonb,   -- [{title, icon, color}]
  p_habits jsonb,  -- [{title, goal (index), rrule, time}]
  p_tasks jsonb,   -- [{title, goal, days (offset), time}]
  p_events jsonb   -- [{title, days, time, minutes, location}]
) returns void language plpgsql as $$
declare
  g jsonb;
  h jsonb;
  v_goal_ids uuid[] := '{}';
  v_id uuid;
  v_year_start date := date_trunc('year', current_date)::date;
  v_year_end date := (date_trunc('year', current_date) + interval '1 year - 1 day')::date;
  v_from date := current_date - 70;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;

  for g in select * from jsonb_array_elements(p_goals) loop
    v_id := (public.create_goal(jsonb_build_object(
      'title', g ->> 'title', 'icon', g ->> 'icon', 'color', g ->> 'color',
      'start_date', v_year_start, 'end_date', v_year_end
    )) -> 'goal' ->> 'id')::uuid;
    v_goal_ids := v_goal_ids || v_id;
  end loop;

  for h in select * from jsonb_array_elements(p_habits) loop
    v_id := (public.create_item(jsonb_build_object(
      'kind', 'habit', 'title', h ->> 'title', 'goal_id', v_goal_ids[(h ->> 'goal')::int],
      'all_day', h ->> 'time' is null,
      'dtstart', case when h ->> 'time' is null then v_from::timestamp else v_from + (h ->> 'time')::time end,
      'duration_minutes', case when h ->> 'time' is null then 0 else 45 end,
      'rrule', h ->> 'rrule', 'visibility', 'friends'
    )) -> 'item' ->> 'id')::uuid;
    perform public.complete_item(v_id, o.d, true)
    from (
      select d::date as d from generate_series(v_from, current_date - 1, interval '1 day') d
    ) o
    where (h ->> 'rrule' = 'FREQ=DAILY'
           or (h ->> 'rrule' like '%BYDAY%' and position(
                 (array['MO','TU','WE','TH','FR','SA','SU'])[extract(isodow from o.d)::int] in h ->> 'rrule') > 0))
      and (extract(doy from o.d)::int * 7 + length(h ->> 'title')) % 9 <> 0;
  end loop;

  for h in select * from jsonb_array_elements(p_tasks) loop
    perform public.create_item(jsonb_build_object(
      'kind', 'task', 'title', h ->> 'title',
      'goal_id', case when h ? 'goal' then v_goal_ids[(h ->> 'goal')::int] end,
      'all_day', h ->> 'time' is null,
      'dtstart', case when h ->> 'time' is null then (current_date + (h ->> 'days')::int)::timestamp
                      else (current_date + (h ->> 'days')::int) + (h ->> 'time')::time end,
      'duration_minutes', case when h ->> 'time' is null then 0 else 30 end
    ));
  end loop;

  for h in select * from jsonb_array_elements(p_events) loop
    perform public.create_item(jsonb_build_object(
      'kind', 'event', 'title', h ->> 'title', 'all_day', false,
      'dtstart', (current_date + (h ->> 'days')::int) + (h ->> 'time')::time,
      'duration_minutes', (h ->> 'minutes')::int, 'location', h ->> 'location'
    ));
  end loop;

  reset role;
end;
$$;

select pg_temp.seed_year(
  '0193a000-0000-7000-8000-000000000001',
  '[{"title": "Correr mi primera 10K", "icon": "footprints", "color": "accent"},
    {"title": "Inglés fluido para el laburo", "icon": "languages", "color": "sky"},
    {"title": "Ahorrar para el viaje a Japón", "icon": "plane", "color": "gold"}]',
  '[{"title": "Salir a correr", "goal": 1, "rrule": "FREQ=WEEKLY;BYDAY=TU,TH,SA", "time": "07:00"},
    {"title": "Gym", "goal": 1, "rrule": "FREQ=WEEKLY;BYDAY=MO,WE,FR", "time": "19:00"},
    {"title": "20 minutos de inglés", "goal": 2, "rrule": "FREQ=DAILY"},
    {"title": "Anotar gastos del día", "goal": 3, "rrule": "FREQ=DAILY"}]',
  '[{"title": "Inscribirme a la carrera de Rosario", "goal": 1, "days": 0, "time": "12:30"},
    {"title": "Pasar 10% del sueldo al plazo fijo", "goal": 3, "days": 1},
    {"title": "Clase de conversación", "goal": 2, "days": 0, "time": "18:00"},
    {"title": "Renovar el pasaporte", "goal": 3, "days": 4}]',
  '[{"title": "Turno médico", "days": 0, "time": "10:30", "minutes": 30, "location": "Hospital Italiano, Rosario"},
    {"title": "Almuerzo con Ana", "days": 2, "time": "13:00", "minutes": 90, "location": "Bv. Oroño 1200"},
    {"title": "Recital", "days": 9, "time": "21:00", "minutes": 180}]'
);

select pg_temp.seed_year(
  '0193a000-0000-7000-8000-000000000003',
  '[{"title": "Run my first 10K", "icon": "footprints", "color": "accent"},
    {"title": "Read 24 books this year", "icon": "book-open", "color": "violet"},
    {"title": "Save for the Japan trip", "icon": "plane", "color": "gold"}]',
  '[{"title": "Morning run", "goal": 1, "rrule": "FREQ=WEEKLY;BYDAY=TU,TH,SA", "time": "07:00"},
    {"title": "Gym", "goal": 1, "rrule": "FREQ=WEEKLY;BYDAY=MO,WE,FR", "time": "19:00"},
    {"title": "Read 30 pages", "goal": 2, "rrule": "FREQ=DAILY"},
    {"title": "Log today''s spending", "goal": 3, "rrule": "FREQ=DAILY"}]',
  '[{"title": "Sign up for the Brooklyn 10K", "goal": 1, "days": 0, "time": "12:30"},
    {"title": "Move 10% of paycheck to savings", "goal": 3, "days": 1},
    {"title": "Book club", "goal": 2, "days": 0, "time": "18:00"},
    {"title": "Renew passport", "goal": 3, "days": 4}]',
  '[{"title": "Dentist", "days": 0, "time": "10:30", "minutes": 30, "location": "5th Ave Dental"},
    {"title": "Lunch with Ana", "days": 2, "time": "13:00", "minutes": 90, "location": "Union Square"},
    {"title": "Concert", "days": 9, "time": "21:00", "minutes": 180}]'
);

-- Gino and Ana are friends (social screens have something to show).
insert into public.friendships (requester_id, addressee_id, status)
values ('0193a000-0000-7000-8000-000000000001', '0193a000-0000-7000-8000-000000000002', 'accepted');
