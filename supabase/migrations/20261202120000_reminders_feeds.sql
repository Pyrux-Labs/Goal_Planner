-- F7 · Reminder jobs, the pg_cron trigger and per-user calendar feeds.
--
-- reminder_jobs holds the *next* fire of each reminder. The web job
-- (/api/jobs/reminders) computes it with @gp/core (rrule + DST), claims due
-- rows with a short lock, sends push and deletes them so the next one gets
-- materialized. Any change to an item or its exceptions drops its jobs.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- ------------------------------------------------------------ invalidation
create function private.drop_reminder_jobs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item uuid;
begin
  -- Separate branches: plpgsql resolves record fields at run time per table.
  if tg_table_name = 'items' then
    v_item := new.id;
  elsif tg_op = 'DELETE' then
    v_item := old.item_id;
  else
    v_item := new.item_id;
  end if;
  delete from public.reminder_jobs j
  using public.reminders r
  where r.id = j.reminder_id and r.item_id = v_item;
  return null;
end;
$$;

create trigger items_drop_reminder_jobs
  after update of dtstart, tzid, all_day, rrule, series_end, deleted_at on public.items
  for each row execute function private.drop_reminder_jobs();

create trigger item_exceptions_drop_reminder_jobs
  after insert or update or delete on public.item_exceptions
  for each row execute function private.drop_reminder_jobs();

-- ------------------------------------------------------------ job helpers
-- Reminders that have no next fire yet, with what the job needs to compute it.
create function public.reminders_to_schedule(p_limit integer default 500)
returns table (
  reminder_id uuid,
  user_id uuid,
  offset_minutes integer,
  item jsonb,
  exceptions jsonb,
  timezone text,
  quiet_start time,
  quiet_end time
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    r.id,
    r.user_id,
    r.offset_minutes,
    jsonb_build_object(
      'id', i.id, 'all_day', i.all_day, 'dtstart', i.dtstart, 'tzid', i.tzid,
      'duration_minutes', i.duration_minutes, 'rrule', i.rrule
    ),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'occurrence_date', e.occurrence_date, 'cancelled', e.cancelled, 'dtstart', e.dtstart,
        'duration_minutes', e.duration_minutes
      ))
      from public.item_exceptions e where e.item_id = i.id
    ), '[]'::jsonb),
    p.timezone,
    p.quiet_start,
    p.quiet_end
  from public.reminders r
  join public.items i on i.id = r.item_id
  join public.profiles p on p.id = r.user_id
  where i.deleted_at is null
    and (i.series_end is null or i.series_end >= (now() at time zone 'utc')::date - 1)
    and not exists (select 1 from public.reminder_jobs j where j.reminder_id = r.id)
  order by r.id
  limit p_limit;
$$;

-- Claims due jobs for two minutes so overlapping runs never double-send.
create function public.claim_reminder_jobs(p_limit integer default 200)
returns table (
  reminder_id uuid,
  user_id uuid,
  item_id uuid,
  occurrence_date date,
  fire_at timestamptz,
  title text,
  kind text,
  location text,
  locale text,
  all_day boolean,
  start_time time,
  done boolean
)
language sql
volatile
security invoker
set search_path = ''
as $$
  with due as (
    select j.reminder_id
    from public.reminder_jobs j
    where j.fire_at <= now() and (j.locked_until is null or j.locked_until < now())
    order by j.fire_at
    limit p_limit
    for update skip locked
  ),
  claimed as (
    update public.reminder_jobs j
    set locked_until = now() + interval '2 minutes'
    from due
    where j.reminder_id = due.reminder_id
    returning j.reminder_id, j.user_id, j.occurrence_date, j.fire_at
  )
  select
    c.reminder_id, c.user_id, i.id, c.occurrence_date, c.fire_at,
    coalesce(x.title, i.title), i.kind, coalesce(x.location, i.location), p.locale,
    i.all_day, coalesce(x.dtstart, i.dtstart)::time,
    exists (
      select 1 from public.entries en
      where en.item_id = i.id and en.occurrence_date = c.occurrence_date and en.status in ('done', 'skipped')
    )
  from claimed c
  join public.reminders r on r.id = c.reminder_id
  join public.items i on i.id = r.item_id
  join public.profiles p on p.id = c.user_id
  left join public.item_exceptions x on x.item_id = i.id and x.occurrence_date = c.occurrence_date;
$$;

revoke all on function public.reminders_to_schedule(integer) from public, anon, authenticated;
revoke all on function public.claim_reminder_jobs(integer) from public, anon, authenticated;
grant execute on function public.reminders_to_schedule(integer) to service_role;
grant execute on function public.claim_reminder_jobs(integer) to service_role;

-- --------------------------------------------------------------- pg_cron
-- Calls the web job every minute. URL in app_config, secret in Vault; with
-- either missing (local without setup, a fresh project) it does nothing.
create function private.run_reminders_job()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value #>> '{}' from public.app_config where key = 'reminders_job_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_job_secret');
begin
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('authorization', 'Bearer ' || v_secret, 'content-type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
end;
$$;

revoke all on function private.run_reminders_job() from public;

select cron.schedule('reminders', '* * * * *', 'select private.run_reminders_job()');

-- ---------------------------------------------------------- calendar feeds
-- One secret feed URL per user. Only the SHA-256 of the token is stored, so
-- the URL is shown once and rotating it revokes the old one.
create table public.calendar_feeds (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.calendar_feeds enable row level security;
grant select, insert, update, delete on public.calendar_feeds to authenticated;
-- "grant all on all tables" in the RLS migration only covered tables that existed then.
grant all on public.calendar_feeds to service_role;

create policy calendar_feeds_all_own on public.calendar_feeds for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
