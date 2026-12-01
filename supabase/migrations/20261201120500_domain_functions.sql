-- F2 · Domain functions. One function per operation, one transaction each,
-- SECURITY INVOKER so RLS protects every row. Web, REST API and MCP all call
-- these; none of them write the tables directly.
--
-- Every write returns jsonb with "action_id" (pass it to undo()) plus the
-- affected row when there is one.
--
-- Error codes: 28000 not_authenticated · P0002 *_not_found ·
-- 22023 invalid input (invalid_field, invalid_scope, occurrence_required,
-- occurrence_out_of_range, occurrence_cancelled, count_requires_rrule).

create function private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return v_uid;
end;
$$;

grant execute on function private.require_uid() to authenticated;

create function private.assert_keys(p_patch jsonb, p_allowed text[])
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_bad text;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_field' using errcode = '22023', detail = 'payload must be an object';
  end if;
  select k into v_bad from jsonb_object_keys(p_patch) k where k <> all (p_allowed) limit 1;
  if v_bad is not null then
    raise exception 'invalid_field' using errcode = '22023', detail = v_bad;
  end if;
end;
$$;

grant execute on function private.assert_keys(jsonb, text[]) to authenticated;

-- ------------------------------------------------------------------- items

create function public.create_item(p_item jsonb, p_reminders integer[] default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_action bigint;
  v_profile public.profiles;
  r public.items;
begin
  perform private.assert_keys(p_item, array[
    'goal_id', 'kind', 'title', 'notes', 'location', 'color', 'all_day', 'dtstart', 'tzid',
    'duration_minutes', 'rrule', 'series_end', 'measure', 'unit', 'daily_target', 'target_op', 'visibility'
  ]);
  v_action := private.begin_action('item.create');

  select * into v_profile from public.profiles where id = v_uid;
  r := jsonb_populate_record(null::public.items, p_item);

  insert into public.items (
    user_id, goal_id, kind, title, notes, location, color, all_day, dtstart, tzid, duration_minutes,
    rrule, series_end, measure, unit, daily_target, target_op, visibility
  ) values (
    v_uid, r.goal_id, r.kind, r.title, r.notes, r.location, r.color, coalesce(r.all_day, true),
    r.dtstart, coalesce(r.tzid, v_profile.timezone), coalesce(r.duration_minutes, 0),
    r.rrule, r.series_end, coalesce(r.measure, 'check'), r.unit, r.daily_target,
    coalesce(r.target_op, 'gte'), coalesce(r.visibility, v_profile.default_visibility, 'private')
  )
  returning * into r;

  -- Default reminder: 1 hour before, only for things with a time.
  insert into public.reminders (item_id, user_id, offset_minutes)
  select r.id, v_uid, o
  from unnest(coalesce(p_reminders, case when r.all_day then '{}'::integer[] else '{60}'::integer[] end)) o
  on conflict do nothing;

  return jsonb_build_object('action_id', v_action, 'item', to_jsonb(r));
end;
$$;

-- Ends the series the day before p_occurrence. Returns the row as it was.
create function private.truncate_series(p_item public.items, p_occurrence date)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.items
  set rrule = private.rrule_with_until(p_item.rrule, p_occurrence - 1, p_item.tzid, p_item.all_day),
      series_end = null
  where id = p_item.id;
end;
$$;

grant execute on function private.truncate_series(public.items, date) to authenticated;

-- Edit or move a series.
--   p_scope 'all'       edit the whole series
--   p_scope 'this'      override one occurrence (title, notes, location, dtstart, duration_minutes)
--   p_scope 'following' split: the old series ends the day before p_occurrence,
--                       a new series starts there with the patch applied
create function public.update_item(
  p_id uuid,
  p_patch jsonb,
  p_scope text default 'all',
  p_occurrence date default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_action bigint;
  v_old public.items;
  v_new public.items;
  v_scope text := p_scope;
  v_first date;
begin
  perform private.assert_keys(p_patch, array[
    'goal_id', 'kind', 'title', 'notes', 'location', 'color', 'all_day', 'dtstart', 'tzid',
    'duration_minutes', 'rrule', 'series_end', 'measure', 'unit', 'daily_target', 'target_op', 'visibility'
  ]);
  if v_scope not in ('all', 'this', 'following') then
    raise exception 'invalid_scope' using errcode = '22023';
  end if;
  v_action := private.begin_action('item.update');

  select * into v_old from public.items
  where id = p_id and user_id = v_uid and deleted_at is null
  for update;
  if not found then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;

  v_first := v_old.dtstart::date;
  if v_scope <> 'all' then
    if v_old.rrule is null then
      v_scope := 'all';
    elsif p_occurrence is null then
      raise exception 'occurrence_required' using errcode = '22023';
    elsif not (v_old.span @> p_occurrence) then
      raise exception 'occurrence_out_of_range' using errcode = '22023';
    elsif v_scope = 'following' and p_occurrence <= v_first then
      v_scope := 'all';
    end if;
  end if;

  if v_scope = 'this' then
    perform private.assert_keys(p_patch, array['title', 'notes', 'location', 'dtstart', 'duration_minutes']);
    insert into public.item_exceptions
      (item_id, user_id, occurrence_date, cancelled, dtstart, duration_minutes, title, notes, location)
    values (
      p_id, v_uid, p_occurrence, false,
      (p_patch ->> 'dtstart')::timestamp,
      (p_patch ->> 'duration_minutes')::integer,
      p_patch ->> 'title', p_patch ->> 'notes', p_patch ->> 'location'
    )
    on conflict (item_id, occurrence_date) do update set
      cancelled = false,
      dtstart = case when p_patch ? 'dtstart' then excluded.dtstart else public.item_exceptions.dtstart end,
      duration_minutes = case when p_patch ? 'duration_minutes' then excluded.duration_minutes else public.item_exceptions.duration_minutes end,
      title = case when p_patch ? 'title' then excluded.title else public.item_exceptions.title end,
      notes = case when p_patch ? 'notes' then excluded.notes else public.item_exceptions.notes end,
      location = case when p_patch ? 'location' then excluded.location else public.item_exceptions.location end;
    return jsonb_build_object('action_id', v_action, 'item', to_jsonb(v_old));
  end if;

  v_new := jsonb_populate_record(v_old, p_patch);
  -- A changed schedule invalidates a caller-computed COUNT end unless resent.
  if not (p_patch ? 'series_end')
     and (v_new.rrule is distinct from v_old.rrule or v_new.dtstart is distinct from v_old.dtstart) then
    v_new.series_end := null;
  end if;

  if v_scope = 'all' then
    update public.items set
      goal_id = v_new.goal_id, kind = v_new.kind, title = v_new.title, notes = v_new.notes,
      location = v_new.location, color = v_new.color, all_day = v_new.all_day, dtstart = v_new.dtstart,
      tzid = v_new.tzid, duration_minutes = v_new.duration_minutes, rrule = v_new.rrule,
      series_end = v_new.series_end, measure = v_new.measure, unit = v_new.unit,
      daily_target = v_new.daily_target, target_op = v_new.target_op, visibility = v_new.visibility
    where id = p_id
    returning * into v_new;
    return jsonb_build_object('action_id', v_action, 'item', to_jsonb(v_new));
  end if;

  -- following
  if v_old.rrule ~ 'COUNT=' and not (p_patch ? 'rrule') then
    raise exception 'count_requires_rrule' using errcode = '22023',
      hint = 'Send the rrule for the new series (remaining COUNT is computed by @gp/core).';
  end if;
  if not (p_patch ? 'dtstart') then
    v_new.dtstart := p_occurrence + v_old.dtstart::time;
  end if;

  perform private.truncate_series(v_old, p_occurrence);

  insert into public.items (
    user_id, goal_id, kind, title, notes, location, color, all_day, dtstart, tzid, duration_minutes,
    rrule, series_end, measure, unit, daily_target, target_op, visibility, split_from
  ) values (
    v_uid, v_new.goal_id, v_new.kind, v_new.title, v_new.notes, v_new.location, v_new.color,
    v_new.all_day, v_new.dtstart, v_new.tzid, v_new.duration_minutes, v_new.rrule,
    case when p_patch ? 'series_end' then v_new.series_end end,
    v_new.measure, v_new.unit, v_new.daily_target, v_new.target_op, v_new.visibility, v_old.id
  )
  returning * into v_new;

  -- Future overrides, entries, reminders and members follow the new series.
  update public.item_exceptions set item_id = v_new.id
  where item_id = v_old.id and occurrence_date >= p_occurrence;
  update public.entries set item_id = v_new.id
  where item_id = v_old.id and occurrence_date >= p_occurrence;
  insert into public.reminders (item_id, user_id, offset_minutes)
  select v_new.id, user_id, offset_minutes from public.reminders where item_id = v_old.id
  on conflict do nothing;
  insert into public.item_members (item_id, user_id, role, notify)
  select v_new.id, user_id, role, notify from public.item_members where item_id = v_old.id
  on conflict do nothing;

  return jsonb_build_object('action_id', v_action, 'item', to_jsonb(v_new));
end;
$$;

-- Delete with scope. 'all' is a soft delete: past entries stay for stats.
create function public.delete_item(p_id uuid, p_scope text default 'all', p_occurrence date default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_action bigint;
  v_old public.items;
  v_scope text := p_scope;
begin
  if v_scope not in ('all', 'this', 'following') then
    raise exception 'invalid_scope' using errcode = '22023';
  end if;
  v_action := private.begin_action('item.delete');

  select * into v_old from public.items
  where id = p_id and user_id = v_uid and deleted_at is null
  for update;
  if not found then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;

  if v_scope <> 'all' then
    if v_old.rrule is null then
      v_scope := 'all';
    elsif p_occurrence is null then
      raise exception 'occurrence_required' using errcode = '22023';
    elsif not (v_old.span @> p_occurrence) then
      raise exception 'occurrence_out_of_range' using errcode = '22023';
    elsif v_scope = 'following' and p_occurrence <= v_old.dtstart::date then
      v_scope := 'all';
    end if;
  end if;

  if v_scope = 'this' then
    insert into public.item_exceptions (item_id, user_id, occurrence_date, cancelled)
    values (p_id, v_uid, p_occurrence, true)
    on conflict (item_id, occurrence_date) do update set cancelled = true;
    delete from public.entries where item_id = p_id and occurrence_date = p_occurrence;
  elsif v_scope = 'following' then
    perform private.truncate_series(v_old, p_occurrence);
    delete from public.item_exceptions where item_id = p_id and occurrence_date >= p_occurrence;
    delete from public.entries where item_id = p_id and occurrence_date >= p_occurrence;
  else
    update public.items set deleted_at = now() where id = p_id;
    delete from public.reminders where item_id = p_id;
  end if;

  return jsonb_build_object('action_id', v_action);
end;
$$;

-- ----------------------------------------------------------------- entries

-- Sets an explicit state for one occurrence (idempotent upsert, never a toggle).
create function public.set_entry(
  p_item_id uuid,
  p_occurrence date,
  p_status text,
  p_value numeric default null,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_action bigint;
  v_item public.items;
  e public.entries;
begin
  v_action := private.begin_action('entry.set');

  select * into v_item from public.items where id = p_item_id and deleted_at is null;
  if not found then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;
  if p_occurrence is null or not (v_item.span @> p_occurrence) then
    raise exception 'occurrence_out_of_range' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.item_exceptions
    where item_id = p_item_id and occurrence_date = p_occurrence and cancelled
  ) then
    raise exception 'occurrence_cancelled' using errcode = '22023';
  end if;

  insert into public.entries (item_id, user_id, occurrence_date, status, value, note)
  values (p_item_id, v_uid, p_occurrence, p_status, p_value, p_note)
  on conflict (item_id, user_id, occurrence_date) do update set
    status = excluded.status, value = excluded.value, note = excluded.note
  returning * into e;

  return jsonb_build_object('action_id', v_action, 'entry', to_jsonb(e));
end;
$$;

create function public.complete_item(p_item_id uuid, p_occurrence date, p_done boolean default true)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select public.set_entry(p_item_id, p_occurrence, case when p_done then 'done' else 'undone' end);
$$;

create function public.log_value(p_item_id uuid, p_occurrence date, p_value numeric, p_note text default null)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select public.set_entry(
    p_item_id, p_occurrence,
    case when p_value is null then 'undone' else 'done' end,
    p_value, p_note
  );
$$;

-- ------------------------------------------------------------------- goals

create function public.create_goal(p_goal jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_action bigint;
  g public.goals;
begin
  perform private.assert_keys(p_goal, array[
    'title', 'description', 'color', 'category', 'start_date', 'end_date',
    'metric_item_id', 'target_value', 'direction'
  ]);
  v_action := private.begin_action('goal.create');
  g := jsonb_populate_record(null::public.goals, p_goal);
  insert into public.goals
    (user_id, title, description, color, category, start_date, end_date, metric_item_id, target_value, direction)
  values
    (v_uid, g.title, g.description, g.color, g.category, g.start_date, g.end_date, g.metric_item_id, g.target_value, g.direction)
  returning * into g;
  return jsonb_build_object('action_id', v_action, 'goal', to_jsonb(g));
end;
$$;

create function public.update_goal(p_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_action bigint;
  g public.goals;
begin
  perform private.assert_keys(p_patch, array[
    'title', 'description', 'color', 'category', 'start_date', 'end_date',
    'metric_item_id', 'target_value', 'direction'
  ]);
  v_action := private.begin_action('goal.update');
  select * into g from public.goals where id = p_id and user_id = v_uid and deleted_at is null for update;
  if not found then
    raise exception 'goal_not_found' using errcode = 'P0002';
  end if;
  g := jsonb_populate_record(g, p_patch);
  update public.goals set
    title = g.title, description = g.description, color = g.color, category = g.category,
    start_date = g.start_date, end_date = g.end_date, metric_item_id = g.metric_item_id,
    target_value = g.target_value, direction = g.direction
  where id = p_id
  returning * into g;
  return jsonb_build_object('action_id', v_action, 'goal', to_jsonb(g));
end;
$$;

-- Atomic: the goal and (optionally) its items go together, or nothing does.
-- Without p_delete_items the items stay and are detached from the goal.
create function public.delete_goal(p_id uuid, p_delete_items boolean default false)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_action bigint;
begin
  v_action := private.begin_action('goal.delete');
  perform 1 from public.goals where id = p_id and user_id = v_uid and deleted_at is null for update;
  if not found then
    raise exception 'goal_not_found' using errcode = 'P0002';
  end if;

  if p_delete_items then
    delete from public.reminders
    where item_id in (select id from public.items where goal_id = p_id and deleted_at is null);
    update public.items set deleted_at = now() where goal_id = p_id and deleted_at is null;
  else
    update public.items set goal_id = null where goal_id = p_id;
  end if;
  update public.goals set deleted_at = now(), metric_item_id = null, target_value = null, direction = null
  where id = p_id;

  return jsonb_build_object('action_id', v_action);
end;
$$;

-- ------------------------------------------------------------------- reads

-- Series that can produce an occurrence inside [p_from, p_to] (local dates),
-- including series with an occurrence moved into the range. Expansion
-- happens in @gp/core.
--
-- SECURITY DEFINER on purpose: under RLS the planner cannot use `span &&` as
-- an index condition (the range operator is not leakproof), so it scans every
-- item of the user. Each branch filters by auth.uid() explicitly instead, with
-- the same visibility as the items_select policy (owner or member).
-- Numbers: docs/perf/f2-range-query.md.
create function public.items_in_range(p_from date, p_to date)
returns setof public.items
language sql
stable
security definer
set search_path = ''
as $$
  select i.*
  from public.items i
  where i.deleted_at is null
    and i.user_id = (select auth.uid())
    and i.span && daterange(p_from, p_to, '[]')
  union
  select i.*
  from public.item_exceptions e
  join public.items i on i.id = e.item_id
  where e.user_id = (select auth.uid())
    and e.dtstart is not null
    and e.dtstart::date between p_from and p_to
    and i.deleted_at is null
  union
  select i.*
  from public.item_members m
  join public.items i on i.id = m.item_id
  where m.user_id = (select auth.uid())
    and i.deleted_at is null
    and i.span && daterange(p_from, p_to, '[]');
$$;

grant execute on function
  public.create_item(jsonb, integer[]),
  public.update_item(uuid, jsonb, text, date),
  public.delete_item(uuid, text, date),
  public.set_entry(uuid, date, text, numeric, text),
  public.complete_item(uuid, date, boolean),
  public.log_value(uuid, date, numeric, text),
  public.create_goal(jsonb),
  public.update_goal(uuid, jsonb),
  public.delete_goal(uuid, boolean),
  public.items_in_range(date, date)
to authenticated, service_role;

-- Safety net: nothing in public/private is callable without an explicit grant.
revoke execute on all functions in schema public, private from public, anon;
-- private is not exposed by the Data API; its helpers check auth.uid() themselves.
grant execute on all functions in schema private to authenticated, service_role;
