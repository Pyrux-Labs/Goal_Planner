-- F2 · Core schema: profiles, goals, items (series, not occurrences),
-- item_exceptions, entries, reminders.

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username extensions.citext unique
    check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text check (char_length(display_name) <= 80),
  avatar_path text check (char_length(avatar_path) <= 300),
  timezone text not null default 'America/Argentina/Buenos_Aires'
    check (private.is_valid_tz(timezone)),
  locale text not null default 'es' check (locale in ('es', 'en')),
  -- ISO weekday: 1 = Monday … 7 = Sunday
  week_start smallint not null default 1 check (week_start between 1 and 7),
  quiet_start time not null default '22:00',
  quiet_end time not null default '08:00',
  default_visibility text not null default 'private'
    check (default_visibility in ('private', 'friends', 'members')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Every auth user gets a profile in the same transaction as the signup, so
-- there is never a user without a row (v1 bug in the OAuth callback).
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_tz text := v_meta ->> 'timezone';
  v_locale text := v_meta ->> 'locale';
begin
  insert into public.profiles (id, display_name, timezone, locale)
  values (
    new.id,
    left(coalesce(v_meta ->> 'full_name', v_meta ->> 'name'), 80),
    case when private.is_valid_tz(v_tz) then v_tz else 'America/Argentina/Buenos_Aires' end,
    case when v_locale in ('es', 'en') then v_locale else 'es' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ------------------------------------------------------------------- goals
create table public.goals (
  id uuid primary key default private.uuid_v7(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 5000),
  color text check (char_length(color) <= 32),
  category text check (char_length(category) <= 40),
  start_date date not null,
  end_date date not null,
  -- Optional measurable target bound to a value habit ("get down to 85 kg").
  metric_item_id uuid,
  target_value numeric,
  direction text check (direction in ('increase', 'decrease')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goals_range check (end_date >= start_date),
  constraint goals_metric_complete check (
    (metric_item_id is null and target_value is null and direction is null)
    or (metric_item_id is not null and target_value is not null and direction is not null)
  )
);

create index goals_user_id_idx on public.goals (user_id) where deleted_at is null;
create index goals_metric_item_id_idx on public.goals (metric_item_id);

create trigger goals_updated_at before update on public.goals
  for each row execute function private.set_updated_at();

-- ------------------------------------------------------------------- items
-- One table for tasks, habits and events. A row is a *series*: dtstart is
-- local wall time in tzid, rrule is RFC 5545 text without the "RRULE:" prefix.
-- Occurrences are expanded in @gp/core; only exceptions and entries are stored.
create table public.items (
  id uuid primary key default private.uuid_v7(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  kind text not null check (kind in ('task', 'habit', 'event')),
  title text not null check (char_length(title) between 1 and 200),
  notes text check (char_length(notes) <= 5000),
  location text check (char_length(location) <= 500),
  color text check (char_length(color) <= 32),
  all_day boolean not null default true,
  dtstart timestamp not null,
  tzid text not null check (private.is_valid_tz(tzid)),
  duration_minutes integer not null default 0 check (duration_minutes between 0 and 525600),
  rrule text check (
    char_length(rrule) <= 500
    and rrule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Za-z0-9,+:-]+)*$'
  ),
  -- Last local date touched by the series (null = open ended). Derived by a
  -- trigger when it can be (single occurrence, UNTIL); for COUNT the caller
  -- passes it from @gp/core. It only narrows range queries.
  series_end date,
  span daterange generated always as (daterange(dtstart::date, series_end, '[]')) stored,
  measure text not null default 'check' check (measure in ('check', 'value')),
  unit text check (char_length(unit) <= 20),
  daily_target numeric check (daily_target > 0),
  target_op text not null default 'gte' check (target_op in ('gte', 'lte')),
  visibility text not null default 'private' check (visibility in ('private', 'friends', 'members')),
  split_from uuid references public.items (id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint items_value_only_habits check (measure = 'check' or kind = 'habit'),
  constraint items_series_end check (series_end is null or series_end >= dtstart::date),
  constraint items_all_day_midnight check (not all_day or dtstart::time = '00:00')
);

-- Range lookups: "series of this user overlapping [from, to]".
create index items_user_span_idx on public.items using gist (user_id, span) where deleted_at is null;
create index items_goal_id_idx on public.items (goal_id);
create index items_split_from_idx on public.items (split_from);

alter table public.goals
  add constraint goals_metric_item_id_fkey
  foreign key (metric_item_id) references public.items (id) on delete set null;

-- Latest local start allowed by an UNTIL clause (date-only UNTIL uses the
-- series start time).
create function private.rrule_until_local(p_rrule text, p_tzid text, p_time time)
returns timestamp
language plpgsql
immutable
set search_path = ''
as $$
declare
  m text[];
begin
  m := regexp_match(p_rrule, 'UNTIL=(\d{8})(T(\d{6})(Z)?)?');
  if m is null then
    return null;
  end if;
  if m[2] is null then
    return to_timestamp(m[1], 'YYYYMMDD')::date + p_time;
  end if;
  if m[4] = 'Z' then
    return (to_timestamp(m[1] || m[3], 'YYYYMMDDHH24MISS')::timestamp at time zone 'UTC') at time zone p_tzid;
  end if;
  return to_timestamp(m[1] || m[3], 'YYYYMMDDHH24MISS')::timestamp;
end;
$$;

-- Replace COUNT/UNTIL so the series ends on p_last (inclusive, local date).
create function private.rrule_with_until(p_rrule text, p_last date, p_tzid text, p_all_day boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select string_agg(part, ';' order by ord)
  from (
    select part, ord
    from unnest(string_to_array(p_rrule, ';')) with ordinality as t (part, ord)
    where part !~ '^(UNTIL|COUNT)='
    union all
    select 'UNTIL=' || case
      when p_all_day then to_char(p_last, 'YYYYMMDD')
      else to_char(((p_last + time '23:59:59') at time zone p_tzid) at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"')
    end, 1000
  ) parts;
$$;

create function private.items_derive_series_end()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_until timestamp;
  v_len interval := make_interval(mins => greatest(new.duration_minutes - 1, 0));
begin
  if new.rrule is null then
    new.series_end := (new.dtstart + v_len)::date;
  else
    v_until := private.rrule_until_local(new.rrule, new.tzid, new.dtstart::time);
    if v_until is not null then
      new.series_end := greatest((v_until + v_len)::date, new.dtstart::date);
    elsif new.rrule ~ 'COUNT=' then
      -- caller-provided (computed by @gp/core); keep it if sane
      if new.series_end is not null and new.series_end < new.dtstart::date then
        new.series_end := null;
      end if;
    else
      new.series_end := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger items_series_end before insert or update of dtstart, rrule, duration_minutes, series_end, tzid
  on public.items for each row execute function private.items_derive_series_end();

create trigger items_updated_at before update on public.items
  for each row execute function private.set_updated_at();

-- --------------------------------------------------------- item_exceptions
-- Per-occurrence override: cancelled, or moved/edited ("this occurrence").
-- occurrence_date is the original local date of the occurrence.
create table public.item_exceptions (
  id uuid primary key default private.uuid_v7(),
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  occurrence_date date not null,
  cancelled boolean not null default false,
  dtstart timestamp,
  duration_minutes integer check (duration_minutes between 0 and 525600),
  title text check (char_length(title) between 1 and 200),
  notes text check (char_length(notes) <= 5000),
  location text check (char_length(location) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, occurrence_date)
);

create index item_exceptions_user_id_idx on public.item_exceptions (user_id);
-- Moved occurrences can land outside the series span: find them by new date.
create index item_exceptions_moved_idx on public.item_exceptions (user_id, ((dtstart)::date)) where dtstart is not null;

create trigger item_exceptions_updated_at before update on public.item_exceptions
  for each row execute function private.set_updated_at();

-- ----------------------------------------------------------------- entries
-- What was done or measured. One row per (item, user, occurrence): writes are
-- upserts that set an explicit state, never a toggle.
create table public.entries (
  id uuid primary key default private.uuid_v7(),
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  occurrence_date date not null,
  status text not null check (status in ('done', 'undone', 'skipped')),
  value numeric check (value between -1000000000 and 1000000000),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, user_id, occurrence_date)
);

create index entries_user_date_idx on public.entries (user_id, occurrence_date);

create trigger entries_updated_at before update on public.entries
  for each row execute function private.set_updated_at();

-- --------------------------------------------------------------- reminders
create table public.reminders (
  id uuid primary key default private.uuid_v7(),
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  offset_minutes integer not null check (offset_minutes between 0 and 40320),
  created_at timestamptz not null default now(),
  unique (item_id, user_id, offset_minutes)
);

create index reminders_user_id_idx on public.reminders (user_id);

-- Next fire time, materialized by the reminders job (F7).
create table public.reminder_jobs (
  reminder_id uuid primary key references public.reminders (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  occurrence_date date not null,
  fire_at timestamptz not null,
  locked_until timestamptz
);

create index reminder_jobs_fire_at_idx on public.reminder_jobs (fire_at);
create index reminder_jobs_user_id_idx on public.reminder_jobs (user_id);
