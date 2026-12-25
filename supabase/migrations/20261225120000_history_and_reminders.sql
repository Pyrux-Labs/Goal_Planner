-- J1 · History and reminders.
--   1. Undo works in a chain. Undoing or redoing a change left a later entry on the same
--      row, so whatever came before it could never be undone. Now it is refused only while
--      what the action wrote is no longer there.
--   2. The history is kept for 15 days, and pg_cron's own log for 7.
--   3. In a shared item, one person's tick silenced everyone's reminder.
--   4. Changing the time zone or the quiet hours also applies to reminders already scheduled.
--   5. The friends' feed starts from my friends and my items instead of walking everyone's
--      records: 800 ms with 2,000 people, 3 ms now.
--   6. Searching people by "a_" no longer finds "ab".
--   7. A repeat rule, a time zone or a date the calendar can't work out is refused. One of
--      those stopped the reminders of everybody and the calendar of whoever shared the item.

-- -------------------------------------------------------------------- undo
/**
 * Whether something changed what an action wrote. Two things have to be true for one of its
 * rows: another action touched it later, and it is no longer as this one left it. An undone
 * change meets only the first. A later split counts too: it copied the change to another part.
 * Runs as the caller, who reads only their own history.
 */
create function private.changed_since(p_action_id bigint)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  -- A schedule goes together: the end of a series was worked out for that start and that rule.
  v_schedule constant text[] := array['all_day', 'dtstart', 'tzid', 'rrule', 'series_end'];
  r record;
  v_cols text[];
  v_now jsonb;
  v_left jsonb;
  v_made text[];
begin
  -- The series was split since: the new part has its own copy of the item and its reminders,
  -- and the days from there on. Undone in the old part alone, the change would stay in the new one.
  -- The ids are read apart: with a cast in the join, RLS makes Postgres go through every item.
  if exists (
    with d as materialized (
      select x.id, x.table_name, x.op, (x.before ->> 'occurrence_date')::date as day,
        case when x.table_name = 'items' then x.row_id
          else (coalesce(x.before, x.after) ->> 'item_id')::uuid end as item_id
      from public.audit_log x
      where x.action_id = p_action_id
    )
    select 1
    from d
    join public.items o on o.id = d.item_id
    join public.items n on n.split_from = o.id
    where (
      d.table_name in ('items', 'reminders')
      -- A record or a changed day moves with the split; one deleted before it has no row to move.
      -- By the end of the rule: `span` also covers the hours of the last day that run into the next.
      or (d.op = 'DELETE'
        and d.day > coalesce(private.rrule_until_local(o.rrule, o.tzid, o.dtstart::time), o.dtstart)::date)
    )
    -- That part wasn't there yet: the first thing that happened to it since is that it appeared.
    and 'INSERT' = (
      select y.op from public.audit_log y
      where y.table_name = 'items' and y.row_id = n.id and y.op <> 'UPDATE'
        and y.id > d.id and y.action_id <> p_action_id
      order by y.id limit 1
    )
  ) then
    return true;
  end if;

  -- What hangs from an item it created goes away with it, however it is now.
  v_made := array(
    select i.id::text
    from public.audit_log x
    join public.items i on i.id = x.row_id and i.split_from is null
    where x.action_id = p_action_id and x.table_name = 'items' and x.op = 'INSERT'
  );

  for r in
    select x.table_name, x.row_id, bool_or(x.op = 'INSERT') as created,
      (array_agg(x.op order by x.id desc))[1] as last_op,
      (array_agg(x.after order by x.id desc))[1] as after
    from public.audit_log x
    where x.action_id = p_action_id
      and (coalesce(x.after, x.before) ->> 'item_id' = any (v_made)) is not true
    group by x.table_name, x.row_id
    having exists (
      select 1 from public.audit_log y
      where y.table_name = x.table_name and y.row_id = x.row_id
        and y.id > min(x.id) and y.action_id <> p_action_id
    )
  loop
    execute format('select to_jsonb(t) from public.%I t where t.id = $1', r.table_name)
      into v_now using r.row_id;
    if (v_now is null) <> (r.last_op = 'DELETE') then
      return true;
    end if;
    continue when v_now is null;

    v_cols := private.writable_columns(r.table_name);
    -- Only what it changed, unless it made or undid a split of this item: the other part is a
    -- copy of the whole of it, so all of it counts.
    if not r.created and not exists (
      select 1 from public.audit_log x
      where x.action_id = p_action_id and x.table_name = 'items'
        and x.before ->> 'split_from' is distinct from x.after ->> 'split_from'
        and coalesce(x.after ->> 'split_from', x.before ->> 'split_from') = r.row_id::text
    ) then
      v_cols := array(
        select distinct c
        from public.audit_log x, unnest(v_cols) c
        where x.action_id = p_action_id and x.table_name = r.table_name and x.row_id = r.row_id
          and x.op = 'UPDATE' and x.before -> c is distinct from x.after -> c
      );
      if r.table_name = 'items' and v_cols && v_schedule then
        v_cols := v_cols || v_schedule;
      end if;
    end if;
    -- Typed again: the time zone of the session may not be the one it was logged with.
    execute format('select to_jsonb(jsonb_populate_record(null::public.%I, $1))', r.table_name)
      into v_left using r.after;
    if exists (
      select 1 from unnest(v_cols) c
      where c <> 'updated_at' and r.after ? c and v_now -> c is distinct from v_left -> c
        -- What it created is the same row in whichever part of the series a split left it.
        and not (r.created and c = 'item_id')
    ) then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

revoke execute on function private.changed_since(bigint) from public, anon;
grant execute on function private.changed_since(bigint) to authenticated, service_role;

create or replace function public.undo(p_action_id bigint)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  a record;
  v_cols text[];
  v_list text;
  v_action bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.audit_log
    where action_id = p_action_id and user_id = v_uid and reverted_at is null
  ) then
    raise exception 'action_not_found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.audit_log
    where action_id = p_action_id and user_id <> v_uid
  ) then
    raise exception 'action_not_owned' using errcode = '42501';
  end if;

  if private.changed_since(p_action_id) then
    raise exception 'action_superseded' using errcode = 'P0001',
      hint = 'Something changed these rows after the action.';
  end if;

  -- Undoing the creation of an item others are in would delete what they recorded in it.
  if exists (
    select 1
    from public.audit_log c
    join public.items i on i.id = c.row_id and i.split_from is null
    where c.action_id = p_action_id and c.table_name = 'items' and c.op = 'INSERT'
      and (
        exists (select 1 from public.item_members m where m.item_id = i.id and m.user_id <> v_uid)
        or exists (select 1 from public.entries e where e.item_id = i.id and e.user_id <> v_uid)
      )
  ) then
    raise exception 'action_superseded' using errcode = 'P0001',
      hint = 'Other people are in it: delete the item instead.';
  end if;

  -- The undo of a split took everything back to the first part, and doing it again moves only what
  -- this history has. The others in it, and the days recorded, changed or cheered since, would stay
  -- behind: past the end of that part nobody sees them.
  if exists (
    with d as materialized (
      select (x.before ->> 'split_from')::uuid as item_id, (
        select private.rrule_until_local(o.before ->> 'rrule', o.before ->> 'tzid', (o.before ->> 'dtstart')::timestamp::time)::date
        from public.audit_log o
        where o.action_id = p_action_id and o.table_name = 'items' and o.op = 'UPDATE'
          and o.row_id = (x.before ->> 'split_from')::uuid
        order by o.id limit 1
      ) as last_day
      from public.audit_log x
      where x.action_id = p_action_id and x.table_name = 'items' and x.op <> 'INSERT'
        and x.before ->> 'split_from' is not null and x.after ->> 'split_from' is null
    ), left_behind as (
      select null::uuid as id from d join public.item_members m on m.item_id = d.item_id and m.user_id <> v_uid
      union all
      select e.id from d join public.entries e on e.item_id = d.item_id and e.occurrence_date > d.last_day
      union all
      select c.id from d join public.item_exceptions c on c.item_id = d.item_id and c.occurrence_date > d.last_day
      union all
      select r.id from d join public.reactions r on r.item_id = d.item_id and r.occurrence_date > d.last_day
    )
    select 1 from left_behind l
    where not exists (select 1 from public.audit_log y where y.action_id = p_action_id and y.row_id = l.id)
  ) then
    raise exception 'action_superseded' using errcode = 'P0001',
      hint = 'Split the series again instead.';
  end if;

  v_action := private.begin_action('undo');
  begin
    perform private.return_split(p_action_id);

    -- Newest first, but what others hang from comes back before them.
    for a in
      select * from public.audit_log where action_id = p_action_id
      order by (op = 'DELETE' and table_name = 'goals') desc, (op = 'DELETE' and table_name = 'items') desc, id desc
    loop
      -- The second part of a split has just brought this same reminder back.
      continue when a.op = 'DELETE' and a.table_name = 'reminders' and exists (
        select 1 from public.audit_log x
        where x.action_id = v_action and x.table_name = 'reminders' and x.op = 'INSERT'
          and x.after -> 'item_id' = a.before -> 'item_id'
          and x.after -> 'offset_minutes' = a.before -> 'offset_minutes'
      );
      v_cols := private.writable_columns(a.table_name);
      if a.op = 'UPDATE' then
        -- Only what the action changed: a split may have moved the row to another part since.
        v_cols := array(select c from unnest(v_cols) c where a.before -> c is distinct from a.after -> c);
        continue when cardinality(v_cols) = 0;
      end if;
      v_list := array_to_string(v_cols, ', ');
      if a.op = 'INSERT' then
        execute format('delete from public.%I where id = $1', a.table_name) using a.row_id;
      elsif a.op = 'UPDATE' then
        execute format(
          'update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = $2',
          a.table_name, v_list, v_list, a.table_name
        ) using a.before, a.row_id;
      else
        execute format(
          'insert into public.%I (id, %s) select id, %s from jsonb_populate_record(null::public.%I, $1)',
          a.table_name, v_list, v_list, a.table_name
        ) using a.before - 'split_from';
      end if;
    end loop;
    -- Parts of a series deleted together come back in any order: joined once all are here.
    with d as materialized (
      select x.row_id, (x.before ->> 'split_from')::uuid as split_from
      from public.audit_log x
      where x.action_id = p_action_id and x.table_name = 'items' and x.op = 'DELETE'
    )
    update public.items i set split_from = o.id
    from d join public.items o on o.id = d.split_from
    where i.id = d.row_id;
  exception
    -- A day recorded again, a goal that is gone: what it brings back no longer fits.
    when unique_violation or check_violation or foreign_key_violation or insufficient_privilege then
      raise exception 'action_superseded' using errcode = 'P0001',
        hint = 'What it would bring back clashes with a later change.';
  end;

  perform private.mark_action_reverted(p_action_id);
  return jsonb_build_object('action_id', v_action);
end;
$$;

-- --------------------------------------------------------------- reminders
-- Same as before, but only the person's own record silences their reminder.
create or replace function public.claim_reminder_jobs(p_limit integer default 200)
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
      where en.item_id = i.id and en.user_id = c.user_id
        and en.occurrence_date = c.occurrence_date and en.status in ('done', 'skipped')
    )
  from claimed c
  join public.reminders r on r.id = c.reminder_id
  join public.items i on i.id = r.item_id
  join public.profiles p on p.id = c.user_id
  left join public.item_exceptions x on x.item_id = i.id and x.occurrence_date = c.occurrence_date;
$$;

/** The next fire was worked out with the old settings. What is already due still goes out. */
create function private.drop_reminder_jobs_of_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reminder_jobs where user_id = new.id and fire_at > now();
  return null;
end;
$$;

create trigger profiles_drop_reminder_jobs
  after update of timezone, quiet_start, quiet_end on public.profiles
  for each row
  when ((old.timezone, old.quiet_start, old.quiet_end) is distinct from (new.timezone, new.quiet_start, new.quiet_end))
  execute function private.drop_reminder_jobs_of_profile();

-- ------------------------------------------------------------------ social
create or replace function public.friend_feed(p_limit integer default 30, p_before timestamptz default null)
returns table (
  item_id uuid, item_title text, item_kind text,
  user_id uuid, username text, display_name text, avatar_path text,
  occurrence_date date, at timestamptz,
  kudos bigint, kudoed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with friends as (
    select case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and (select auth.uid()) in (f.requester_id, f.addressee_id)
  ),
  recent as (
    -- What my friends did in items their friends can see.
    select e.id
    from friends f
    join public.entries e on e.user_id = f.id
    join public.items i on i.id = e.item_id and i.visibility = 'friends'
    where e.status = 'done' and e.updated_at > now() - interval '14 days'
      and (p_before is null or e.updated_at < p_before)
    union
    -- What anyone did in the shared items I am in.
    select e.id
    from (
      select i.id from public.items i where i.user_id = (select auth.uid())
      union
      select m.item_id from public.item_members m where m.user_id = (select auth.uid())
    ) mine
    join public.items i on i.id = mine.id and i.visibility <> 'private'
    join public.entries e on e.item_id = i.id
    where e.status = 'done' and e.updated_at > now() - interval '14 days'
      and (p_before is null or e.updated_at < p_before)
  )
  select i.id, i.title, i.kind,
    p.id, p.username::text, p.display_name, p.avatar_path,
    e.occurrence_date, e.updated_at,
    (select count(*) from public.reactions r
      where r.item_id = e.item_id and r.to_user_id = e.user_id and r.occurrence_date = e.occurrence_date),
    exists (select 1 from public.reactions r
      where r.item_id = e.item_id and r.to_user_id = e.user_id and r.occurrence_date = e.occurrence_date
        and r.from_user_id = (select auth.uid()))
  from recent
  join public.entries e on e.id = recent.id
  join public.items i on i.id = e.item_id and i.deleted_at is null
  join public.profiles p on p.id = e.user_id
  where e.user_id <> (select auth.uid())
    and not private.blocked_between(e.user_id, (select auth.uid()))
  order by e.updated_at desc
  limit least(greatest(p_limit, 1), 100);
$$;

create or replace function public.search_profiles(p_query text)
returns table (id uuid, username text, display_name text, avatar_path text, relation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_q text := lower(trim(p_query));
begin
  if char_length(v_q) < 2 or char_length(v_q) > 30 or v_q !~ '^[a-z0-9_]+$' then
    return;
  end if;
  return query
  select p.id, p.username::text, p.display_name, p.avatar_path,
    case
      when f.status = 'accepted' then 'friend'
      when f.status = 'pending' and f.requester_id = v_uid then 'outgoing'
      when f.status = 'pending' then 'incoming'
      else 'none'
    end
  from public.profiles p
  left join public.friendships f
    on least(f.requester_id, f.addressee_id) = least(p.id, v_uid)
   and greatest(f.requester_id, f.addressee_id) = greatest(p.id, v_uid)
  where p.username is not null
    and p.id <> v_uid
    and starts_with(p.username::text, v_q)
    and not private.blocked_between(p.id, v_uid)
  order by p.username = v_q desc, p.username
  limit 10;
end;
$$;

-- -------------------------------------------------- rules, zones and dates
/**
 * A repeat rule the calendar can work out: these parts, each one once. Same shape as
 * `RRULE_PATTERN` in packages/core/src/schemas.ts. Hours, minutes and seconds stay out:
 * they multiply the work of everyone who reads the series.
 */
create function private.is_valid_rrule(p_rrule text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case when char_length(p_rrule) > 500 then false else
    p_rrule ~ ('^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;('
      || 'INTERVAL=[1-9][0-9]{0,3}'
      || '|COUNT=[1-9][0-9]{0,3}'
      || '|UNTIL=[0-9]{4}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])(T([01][0-9]|2[0-3])[0-5][0-9][0-5][0-9]Z)?'
      || '|BYDAY=([+-]?[1-9][0-9]?)?(MO|TU|WE|TH|FR|SA|SU)(,([+-]?[1-9][0-9]?)?(MO|TU|WE|TH|FR|SA|SU))*'
      || '|BYMONTHDAY=[+-]?[1-9][0-9]?(,[+-]?[1-9][0-9]?)*'
      || '|BYMONTH=[1-9][0-9]?(,[1-9][0-9]?)*'
      || '|BYYEARDAY=[+-]?[1-9][0-9]{0,2}(,[+-]?[1-9][0-9]{0,2})*'
      || '|BYWEEKNO=[+-]?[1-9][0-9]?(,[+-]?[1-9][0-9]?)*'
      || '|BYSETPOS=[+-]?[1-9][0-9]{0,2}(,[+-]?[1-9][0-9]{0,2})*'
      || '|WKST=(MO|TU|WE|TH|FR|SA|SU)'
      || '))*$')
    and p_rrule !~ ';([A-Z]+)=.*;\1='
  end;
$$;

revoke execute on function private.is_valid_rrule(text) from public, anon;
grant execute on function private.is_valid_rrule(text) to authenticated, service_role;

/**
 * True for the names of the IANA list. Postgres also takes abbreviations ("ART"), POSIX
 * specs ("ABC5") and its own "posix/…" copies, which no browser knows.
 */
create or replace function private.is_valid_tz(p_tz text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
begin
  if p_tz is null
    or p_tz ~* '^(posix|right)/'
    or p_tz !~* ('^([a-z_]+(/[a-z_-]+){1,2}|etc/gmt(0|[+-][0-9]|[+]1[0-2]|-1[0-4])'
      || '|UTC|UCT|GMT|GMT[+-]?0|Greenwich|Universal|Zulu'
      || '|CET|EET|MET|WET|EST|MST|HST|CST6CDT|EST5EDT|MST7MDT|PST8PDT'
      || '|Cuba|Egypt|Eire|GB|GB-Eire|Hongkong|Iceland|Iran|Israel|Jamaica|Japan|Kwajalein|Libya'
      || '|Navajo|NZ|NZ-CHAT|Poland|Portugal|PRC|ROC|ROK|Singapore|Turkey|W-SU)$')
  then
    return false;
  end if;
  perform now() at time zone p_tz;
  return true;
exception when others then
  return false;
end;
$$;

alter table public.items
  drop constraint items_rrule_check,
  add constraint items_rrule_check check (private.is_valid_rrule(rrule)),
  add constraint items_dtstart_check check (dtstart >= '0001-01-01' and dtstart < '10000-01-01');

alter table public.item_exceptions
  add constraint item_exceptions_occurrence_date_check
    check (occurrence_date >= '0001-01-01' and occurrence_date < '10000-01-01'),
  add constraint item_exceptions_dtstart_check check (dtstart >= '0001-01-01' and dtstart < '10000-01-01');

-- ----------------------------------------------------------------- cleanup
select cron.schedule(
  'history-cleanup', '29 3 * * *',
  $$ delete from public.audit_log where created_at < now() - interval '15 days'; $$
);

-- Reminders with nothing ahead are parked at infinity by the job (apps/web/lib/reminders-job.ts);
-- each night they get another look, for what is more than a year away.
select cron.schedule(
  'reminders-cleanup', '31 3 * * *',
  $$ delete from public.reminder_jobs where fire_at = 'infinity';
     delete from cron.job_run_details where end_time < now() - interval '7 days'; $$
);
