-- F13 · Redesign.
--   1. Measurable habits are gone (Gino, 2026-12-07: "tracking your weight is out of
--      the app's scope"): items lose measure/unit/daily_target/target_op, entries lose
--      value, goals lose their metric (metric_item_id/target_value/direction), and
--      log_value() disappears. A goal's progress is the completion of its items.
--   2. Goals get an icon from a curated lucide list (mirrored in @gp/core goal-icons).
--   3. profiles.onboarded_at marks the end of the first-run flow.

-- --------------------------------------------------------------- functions
-- Drop everything whose signature or return type changes before the columns go.
drop function public.log_value(uuid, date, numeric, text);
drop function public.complete_item(uuid, date, boolean);
drop function public.set_entry(uuid, date, text, numeric, text);
drop function public.friend_feed(integer, timestamptz);

drop policy goals_all_own on public.goals;

-- ------------------------------------------------------------------ tables
alter table public.goals drop constraint goals_metric_complete;
drop index public.goals_metric_item_id_idx;
alter table public.goals
  drop column metric_item_id,
  drop column target_value,
  drop column direction;

alter table public.items drop constraint items_value_only_habits;
alter table public.items
  drop column measure,
  drop column unit,
  drop column daily_target,
  drop column target_op;

alter table public.entries drop column value;

alter table public.goals add column icon text not null default 'target' check (icon in (
  'heart-pulse', 'dumbbell', 'bike', 'footprints', 'apple', 'droplet', 'moon', 'brain',
  'book-open', 'graduation-cap', 'languages', 'pen-line', 'lightbulb',
  'briefcase', 'laptop', 'code', 'rocket', 'presentation',
  'piggy-bank', 'wallet', 'trending-up', 'coins',
  'palette', 'music', 'camera', 'guitar', 'pen-tool',
  'users', 'heart', 'baby', 'dog', 'hand-heart',
  'house', 'sprout', 'utensils', 'coffee', 'sun',
  'plane', 'mountain', 'map',
  'target', 'trophy', 'star', 'flame', 'sparkles'
));

alter table public.profiles add column onboarded_at timestamptz;

create policy goals_all_own on public.goals for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ------------------------------------------------------------------- items
create or replace function public.create_item(p_item jsonb, p_reminders integer[] default null)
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
    'duration_minutes', 'rrule', 'series_end', 'visibility'
  ]);
  v_action := private.begin_action('item.create');

  select * into v_profile from public.profiles where id = v_uid;
  r := jsonb_populate_record(null::public.items, p_item);

  insert into public.items (
    user_id, goal_id, kind, title, notes, location, color, all_day, dtstart, tzid, duration_minutes,
    rrule, series_end, visibility
  ) values (
    v_uid, r.goal_id, r.kind, r.title, r.notes, r.location, r.color, coalesce(r.all_day, true),
    r.dtstart, coalesce(r.tzid, v_profile.timezone), coalesce(r.duration_minutes, 0),
    r.rrule, r.series_end, coalesce(r.visibility, v_profile.default_visibility, 'private')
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

create or replace function public.update_item(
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
    'duration_minutes', 'rrule', 'series_end', 'visibility'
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
      series_end = v_new.series_end, visibility = v_new.visibility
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
    rrule, series_end, visibility, split_from
  ) values (
    v_uid, v_new.goal_id, v_new.kind, v_new.title, v_new.notes, v_new.location, v_new.color,
    v_new.all_day, v_new.dtstart, v_new.tzid, v_new.duration_minutes, v_new.rrule,
    case when p_patch ? 'series_end' then v_new.series_end end,
    v_new.visibility, v_old.id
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

-- ----------------------------------------------------------------- entries
-- Sets an explicit state for one occurrence (idempotent upsert, never a toggle).
create function public.set_entry(
  p_item_id uuid,
  p_occurrence date,
  p_status text,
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

  insert into public.entries (item_id, user_id, occurrence_date, status, note)
  values (p_item_id, v_uid, p_occurrence, p_status, p_note)
  on conflict (item_id, user_id, occurrence_date) do update set
    status = excluded.status, note = excluded.note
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

-- ------------------------------------------------------------------- goals
create or replace function public.create_goal(p_goal jsonb)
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
    'title', 'description', 'color', 'category', 'icon', 'start_date', 'end_date'
  ]);
  v_action := private.begin_action('goal.create');
  g := jsonb_populate_record(null::public.goals, p_goal);
  insert into public.goals (user_id, title, description, color, category, icon, start_date, end_date)
  values (v_uid, g.title, g.description, g.color, g.category, coalesce(g.icon, 'target'), g.start_date, g.end_date)
  returning * into g;
  return jsonb_build_object('action_id', v_action, 'goal', to_jsonb(g));
end;
$$;

create or replace function public.update_goal(p_id uuid, p_patch jsonb)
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
    'title', 'description', 'color', 'category', 'icon', 'start_date', 'end_date'
  ]);
  v_action := private.begin_action('goal.update');
  select * into g from public.goals where id = p_id and user_id = v_uid and deleted_at is null for update;
  if not found then
    raise exception 'goal_not_found' using errcode = 'P0002';
  end if;
  g := jsonb_populate_record(g, p_patch);
  update public.goals set
    title = g.title, description = g.description, color = g.color, category = g.category,
    icon = g.icon, start_date = g.start_date, end_date = g.end_date
  where id = p_id
  returning * into g;
  return jsonb_build_object('action_id', v_action, 'goal', to_jsonb(g));
end;
$$;

create or replace function public.delete_goal(p_id uuid, p_delete_items boolean default false)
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
  update public.goals set deleted_at = now() where id = p_id;

  return jsonb_build_object('action_id', v_action);
end;
$$;

-- ----------------------------------------------------------------- feed
create function public.friend_feed(p_limit integer default 30, p_before timestamptz default null)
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
  select i.id, i.title, i.kind,
    p.id, p.username::text, p.display_name, p.avatar_path,
    e.occurrence_date, e.updated_at,
    (select count(*) from public.reactions r
      where r.item_id = e.item_id and r.to_user_id = e.user_id and r.occurrence_date = e.occurrence_date),
    exists (select 1 from public.reactions r
      where r.item_id = e.item_id and r.to_user_id = e.user_id and r.occurrence_date = e.occurrence_date
        and r.from_user_id = (select auth.uid()))
  from public.entries e
  join public.items i on i.id = e.item_id and i.deleted_at is null
  join public.profiles p on p.id = e.user_id
  where e.status = 'done'
    and e.user_id <> (select auth.uid())
    and e.updated_at > now() - interval '14 days'
    and (p_before is null or e.updated_at < p_before)
    and not private.blocked_between(e.user_id, (select auth.uid()))
    and (
      (i.visibility = 'friends' and private.are_friends(e.user_id, (select auth.uid())))
      or (i.visibility <> 'private' and private.can_access_item(i.id))
    )
  order by e.updated_at desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- -------------------------------------------------------------- api_call
create or replace function public.api_call(
  p_user uuid,
  p_actor_kind text,
  p_actor_id text,
  p_access text,
  p_fn text,
  p_args jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb);
  v_from date;
  v_to date;
  v_q text;
begin
  if p_actor_kind not in ('token', 'oauth') or p_access not in ('read', 'read_write') then
    raise exception 'invalid_actor' using errcode = '22023';
  end if;
  -- Scopes are checked by the web layer too; this keeps a read-only token read-only even if it isn't.
  if p_access = 'read' and p_fn not in ('agenda_data', 'get_item', 'search', 'list_goals') then
    raise exception 'read_only' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('app.actor_kind', p_actor_kind, true);
  perform set_config('app.actor_id', coalesce(p_actor_id, ''), true);
  perform set_config('app.idempotency_key', coalesce(p_idempotency_key, ''), true);
  -- Everything below runs as the user: RLS on, service_role privileges off.
  set local role authenticated;

  case p_fn
    when 'agenda_data' then
      v_from := (a ->> 'from')::date;
      v_to := (a ->> 'to')::date;
      if v_from is null or v_to is null or v_to < v_from or v_to - v_from > 400 then
        raise exception 'invalid_range' using errcode = '22023';
      end if;
      return (
        with it as (select * from public.items_in_range(v_from - 1, v_to + 1))
        select jsonb_build_object(
          'items', coalesce((select jsonb_agg(to_jsonb(it)) from it), '[]'::jsonb),
          'exceptions', coalesce((
            select jsonb_agg(to_jsonb(e)) from public.item_exceptions e where e.item_id in (select id from it)
          ), '[]'::jsonb),
          'entries', coalesce((
            select jsonb_agg(to_jsonb(en)) from public.entries en
            where en.item_id in (select id from it) and en.occurrence_date between v_from - 1 and v_to + 1
          ), '[]'::jsonb),
          'goals', coalesce((
            select jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'color', g.color, 'icon', g.icon))
            from public.goals g where g.deleted_at is null
          ), '[]'::jsonb)
        )
      );
    when 'get_item' then
      return (
        select to_jsonb(i) - 'span' from public.items i
        where i.id = (a ->> 'id')::uuid and i.deleted_at is null
      );
    when 'search' then
      v_q := '%' || replace(replace(replace(coalesce(a ->> 'query', ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
      return jsonb_build_object(
        'items', coalesce((
          select jsonb_agg(x) from (
            select jsonb_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'dtstart', i.dtstart,
                                      'rrule', i.rrule, 'goal_id', i.goal_id, 'all_day', i.all_day) as x
            from public.items i
            where i.deleted_at is null and (i.title ilike v_q or i.notes ilike v_q)
            order by i.updated_at desc
            limit 50
          ) s
        ), '[]'::jsonb),
        'goals', coalesce((
          select jsonb_agg(x) from (
            select to_jsonb(g) as x from public.goals g
            where g.deleted_at is null and g.title ilike v_q
            order by g.end_date
            limit 50
          ) s
        ), '[]'::jsonb)
      );
    when 'list_goals' then
      return coalesce((select jsonb_agg(to_jsonb(g) order by g.end_date) from public.goals g where g.deleted_at is null), '[]'::jsonb);
    when 'create_item' then
      return public.create_item(
        a -> 'item',
        case when a ? 'reminders' then array(select jsonb_array_elements_text(a -> 'reminders')::integer) end
      );
    when 'update_item' then
      return public.update_item((a ->> 'id')::uuid, a -> 'patch', coalesce(a ->> 'scope', 'all'), (a ->> 'occurrence')::date);
    when 'delete_item' then
      return public.delete_item((a ->> 'id')::uuid, coalesce(a ->> 'scope', 'all'), (a ->> 'occurrence')::date);
    when 'set_entry' then
      return public.set_entry((a ->> 'item_id')::uuid, (a ->> 'occurrence')::date, a ->> 'status', a ->> 'note');
    when 'create_goal' then
      return public.create_goal(a -> 'goal');
    when 'update_goal' then
      return public.update_goal((a ->> 'id')::uuid, a -> 'patch');
    when 'delete_goal' then
      return public.delete_goal((a ->> 'id')::uuid, coalesce((a ->> 'delete_items')::boolean, false));
    when 'undo' then
      return public.undo((a ->> 'action_id')::bigint);
    else
      raise exception 'unknown_function' using errcode = '22023';
  end case;
end;
$$;

-- ------------------------------------------------------------------ grants
grant execute on function
  public.set_entry(uuid, date, text, text),
  public.complete_item(uuid, date, boolean)
to authenticated, service_role;
revoke execute on function public.friend_feed(integer, timestamptz) from public, anon;
grant execute on function public.friend_feed(integer, timestamptz) to authenticated;
revoke execute on function public.set_entry(uuid, date, text, text), public.complete_item(uuid, date, boolean) from public, anon;
