-- J1 · Who can reach shared data. Closes what the API allowed and the app never did:
--   1. Friendships change only through their functions: whoever got a request could rewrite
--      it to come from anyone, already accepted, and see that person's friends-only items.
--      Ending one closes the friend links of whoever ends it.
--   2. A member row is edited only by its own person, and only the notify switch: an owner
--      could put a stranger in an item, and someone removed could walk back in.
--   3. Out of an item means out of its reminders and of every part of its series, and whoever
--      the owner takes out can't come back with an old link. The parts of a series are always
--      the same person's. An item in the trash is gone for its members too.
--   4. "This and following" works on a shared series (RLS refused the members' rows, so it
--      always failed), undoing it keeps what the others recorded, and joining a series split
--      ahead of time means all of it.
--   5. One browser, one person: turning notifications on moves its subscription to whoever
--      is signed in. 20 devices per person.
--   6. Tokens issued to a connected AI open the API and MCP only, where "read only" and
--      "revoked" are enforced. They also opened the Data API and the avatars bucket.
--   7. Undo puts back only what its action changed, and never deletes an item others are in.

-- ------------------------------------------------------------- friendships
drop policy friendships_insert on public.friendships;
drop policy friendships_update on public.friendships;
revoke insert, update on public.friendships from authenticated;

/**
 * Unfriend, cancel my request or decline theirs. Ending a friendship closes my friend links
 * too: the one that made us friends would do it again.
 */
create or replace function public.remove_friend(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_status text;
begin
  delete from public.friendships
  where least(requester_id, addressee_id) = least(p_user_id, v_uid)
    and greatest(requester_id, addressee_id) = greatest(p_user_id, v_uid)
  returning status into v_status;
  if v_status = 'accepted' then
    update public.invites set revoked_at = now()
    where inviter_id = v_uid and kind = 'friend' and revoked_at is null;
  end if;
end;
$$;

-- ----------------------------------------------------------------- members
revoke insert, update on public.item_members from authenticated;
grant update (notify) on public.item_members to authenticated;

drop policy item_members_update on public.item_members;
create policy item_members_update on public.item_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

/** Owner or member. Members lose sight of an item while it is in the trash. */
create or replace function private.can_access_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.items
    where id = p_item_id and user_id = (select auth.uid())
  ) or exists (
    select 1 from public.item_members m
    join public.items i on i.id = m.item_id
    where m.item_id = p_item_id and m.user_id = (select auth.uid()) and i.deleted_at is null
  );
$$;

/**
 * Every part of the series an item belongs to: splits link each part to the one before it. Only
 * those of the same owner: a link to someone else's item would open it to whoever is in this one.
 */
create function private.series_parts(p_item_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with recursive earlier as (
    select id, split_from, user_id from public.items where id = p_item_id
    union
    select i.id, i.split_from, i.user_id from public.items i
    join earlier e on i.id = e.split_from and i.user_id = e.user_id
  ), parts as (
    select id, user_id from earlier
    union
    select i.id, i.user_id from public.items i
    join parts p on i.split_from = p.id and i.user_id = p.user_id
  )
  select id from parts;
$$;

-- Creating an item already asked for this; changing one didn't.
alter policy items_update on public.items
  with check (
    user_id = (select auth.uid())
    and (goal_id is null or private.is_goal_owner(goal_id))
    and (split_from is null or private.is_item_owner(split_from))
  );

/**
 * Left, removed or blocked: out of every part of the series, with no more reminders of its
 * title and place. When it was the owner's doing the open invites go too, or the link that
 * let them in would do it again.
 */
create function private.member_out()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select user_id from public.items where id = old.item_id);
begin
  -- The item itself is going (one part of a series can), or it's the owner's own row.
  if v_owner is null or v_owner = old.user_id then
    return null;
  end if;
  delete from public.reminders where item_id = old.item_id and user_id = old.user_id;
  delete from public.item_members
  where user_id = old.user_id and item_id in (select private.series_parts(old.item_id));
  if v_owner = (select auth.uid()) then
    update public.invites set revoked_at = now()
    where item_id in (select private.series_parts(old.item_id)) and revoked_at is null;
  end if;
  return null;
end;
$$;

create trigger item_members_out
  after delete on public.item_members
  for each row execute function private.member_out();

/** Into a shared item: every part of its series still going on, or a split ahead of time would hide one. */
create function private.join_series(p_item_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_part uuid;
begin
  for v_part in
    select id from public.items
    where id in (select private.series_parts(p_item_id)) and deleted_at is null
      -- Today where the owner lives may still be yesterday here.
      and (id = p_item_id or series_end is null or series_end >= current_date - 1)
  loop
    perform private.ensure_owner_member(v_part);
    insert into public.item_members (item_id, user_id, role) values (v_part, p_user_id, 'member')
    on conflict (item_id, user_id) do nothing;
  end loop;
end;
$$;

create or replace function public.accept_invite(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v public.invites;
begin
  select * into v from public.invites where token_hash = p_token_hash for update;
  if v.id is null or v.revoked_at is not null or v.expires_at <= now() or v.uses >= v.max_uses
     or private.blocked_between(v.inviter_id, v_uid) then
    raise exception 'invite_invalid' using errcode = 'P0002';
  end if;
  if v.inviter_id = v_uid then
    raise exception 'own_invite' using errcode = '22023';
  end if;

  if v.kind = 'friend' then
    insert into public.friendships (requester_id, addressee_id, status, responded_at)
    values (v.inviter_id, v_uid, 'accepted', now())
    on conflict ((least(requester_id, addressee_id)), (greatest(requester_id, addressee_id)))
    do update set status = 'accepted', responded_at = coalesce(public.friendships.responded_at, now());
  else
    if not exists (select 1 from public.items where id = v.item_id and deleted_at is null) then
      raise exception 'invite_invalid' using errcode = 'P0002';
    end if;
    perform private.join_series(v.item_id, v_uid);
  end if;

  update public.invites set uses = uses + 1 where id = v.id;
  return jsonb_build_object('kind', v.kind, 'item_id', v.item_id);
end;
$$;

create or replace function public.share_item(p_item_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  if not exists (select 1 from public.items where id = p_item_id and user_id = v_uid and deleted_at is null) then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;
  if not private.are_friends(v_uid, p_user_id) then
    raise exception 'not_friends' using errcode = '42501';
  end if;
  perform private.join_series(p_item_id, p_user_id);
end;
$$;

-- Those that people who already left still had.
delete from public.reminders r
where not exists (select 1 from public.items i where i.id = r.item_id and i.user_id = r.user_id)
  and not exists (select 1 from public.item_members m where m.item_id = r.item_id and m.user_id = r.user_id);

-- ----------------------------------------------------- splitting a series
/**
 * A split leaves the future of a series in a new item. Everyone in it, their reminders and
 * the open invites go along, with what was recorded and cheered from that day on. Definer
 * because most of those rows are other people's; the caller must own both parts.
 */
create function private.carry_split(p_old uuid, p_new uuid, p_from date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.items n
    join public.items o on o.id = n.split_from
    where n.id = p_new and o.id = p_old
      and n.user_id = (select auth.uid()) and o.user_id = (select auth.uid())
  ) then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;

  insert into public.item_members (item_id, user_id, role, notify, joined_at)
  select p_new, user_id, role, notify, joined_at from public.item_members where item_id = p_old
  on conflict do nothing;
  insert into public.reminders (item_id, user_id, offset_minutes)
  select p_new, user_id, offset_minutes from public.reminders where item_id = p_old
  on conflict do nothing;
  update public.entries set item_id = p_new where item_id = p_old and occurrence_date >= p_from;
  update public.reactions set item_id = p_new where item_id = p_old and occurrence_date >= p_from;
  update public.invites set item_id = p_new where item_id = p_old;
end;
$$;

/**
 * Undoing a split deletes the new part, and the cascade would take with it what came after
 * the split and other people's rows: they go back to the original first.
 */
create function private.return_split(p_action_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new uuid;
  v_old uuid;
begin
  select n.id, o.id into v_new, v_old
  from public.audit_log a
  join public.items n on n.id = a.row_id
  join public.items o on o.id = n.split_from
  where a.action_id = p_action_id and a.table_name = 'items' and a.op = 'INSERT'
    and n.user_id = (select auth.uid()) and o.user_id = (select auth.uid())
  -- What someone is recording right now is waited for: missed here, it would go with the new part.
  for update of n, o;
  if not found then
    return;
  end if;

  insert into public.item_members (item_id, user_id, role, notify, joined_at)
  select v_old, user_id, role, notify, joined_at from public.item_members where item_id = v_new
  on conflict do nothing;
  insert into public.reminders (item_id, user_id, offset_minutes)
  select v_old, user_id, offset_minutes from public.reminders where item_id = v_new
  on conflict do nothing;
  update public.item_exceptions e set item_id = v_old
  where e.item_id = v_new and not exists (
    select 1 from public.item_exceptions x
    where x.item_id = v_old and x.occurrence_date = e.occurrence_date
  );
  update public.entries e set item_id = v_old
  where e.item_id = v_new and not exists (
    select 1 from public.entries x
    where x.item_id = v_old and x.user_id = e.user_id and x.occurrence_date = e.occurrence_date
  );
  update public.reactions r set item_id = v_old
  where r.item_id = v_new and not exists (
    select 1 from public.reactions x
    where x.item_id = v_old and x.from_user_id = r.from_user_id and x.to_user_id = r.to_user_id
      and x.occurrence_date = r.occurrence_date and x.kind = r.kind
  );
  update public.invites set item_id = v_old where item_id = v_new;
end;
$$;

create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_owner uuid := (v_row ->> 'user_id')::uuid;
  v_uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;
  -- Other people's rows that move or go along (a split, a removed member) aren't this user's to undo.
  -- An item that opens up because someone joined is a change in its owner's history, never in theirs.
  if v_uid <> v_owner and tg_table_name <> 'items' then
    return null;
  end if;

  insert into public.audit_log
    (action_id, user_id, actor_kind, actor_id, action, op, table_name, row_id, before, after, idempotency_key)
  values (
    coalesce(nullif(current_setting('app.action_id', true), '')::bigint, -txid_current()),
    v_owner,
    coalesce(
      nullif(current_setting('app.actor_kind', true), ''),
      case when v_uid = v_owner then 'user' else 'system' end
    ),
    nullif(current_setting('app.actor_id', true), ''),
    coalesce(nullif(current_setting('app.action', true), ''), tg_table_name || '.' || lower(tg_op)),
    tg_op,
    tg_table_name,
    (v_row ->> 'id')::uuid,
    v_old,
    v_new,
    nullif(current_setting('app.idempotency_key', true), '')
  );
  return null;
end;
$$;

create or replace function public.update_item(p_id uuid, p_patch jsonb, p_scope text default 'all', p_occurrence date default null)
returns jsonb
language plpgsql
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
  perform private.carry_split(v_old.id, v_new.id, p_occurrence);

  return jsonb_build_object('action_id', v_action, 'item', to_jsonb(v_new));
end;
$$;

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

  if exists (
    select 1
    from public.audit_log x
    join public.audit_log y
      on y.table_name = x.table_name and y.row_id = x.row_id and y.id > x.id and y.action_id <> x.action_id
    where x.action_id = p_action_id
  ) then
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

  -- The undo of a split took the others back to the first part: the second would return without them.
  if exists (
    select 1
    from public.audit_log d
    join public.item_members m on m.item_id = (d.before ->> 'split_from')::uuid and m.user_id <> v_uid
    where d.action_id = p_action_id and d.table_name = 'items' and d.op = 'DELETE'
  ) then
    raise exception 'action_superseded' using errcode = 'P0001',
      hint = 'Split the series again instead.';
  end if;

  v_action := private.begin_action('undo');
  perform private.return_split(p_action_id);

  -- Newest first, but what others hang from comes back before them.
  for a in
    select * from public.audit_log where action_id = p_action_id
    order by (op = 'DELETE' and table_name = 'goals') desc, (op = 'DELETE' and table_name = 'items') desc, id desc
  loop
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
  update public.items i
  set split_from = (d.before ->> 'split_from')::uuid
  from public.audit_log d
  where d.action_id = p_action_id and d.table_name = 'items' and d.op = 'DELETE' and i.id = d.row_id
    and exists (select 1 from public.items o where o.id = (d.before ->> 'split_from')::uuid);

  perform private.mark_action_reverted(p_action_id);
  return jsonb_build_object('action_id', v_action);
end;
$$;

-- ----------------------------------------------------------- notifications
/** A browser has one subscription: turning notifications on makes it the signed-in user's. */
create function public.save_web_push(p_endpoint text, p_keys jsonb, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  insert into public.push_subscriptions as s (user_id, kind, endpoint, keys, user_agent)
  values (v_uid, 'webpush', p_endpoint, p_keys, p_user_agent)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, keys = excluded.keys, user_agent = excluded.user_agent, created_at = now()
    -- Someone else's only with its keys: the same browser has them, a leaked address doesn't.
    where s.user_id = v_uid or s.keys = excluded.keys;
  if not found then
    raise exception 'endpoint_in_use' using errcode = '42501';
  end if;
end;
$$;

/** Each send goes to every device: keep the newest 20. */
create function private.cap_push_subscriptions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions
  where id in (
    select id from public.push_subscriptions
    where user_id = new.user_id
    order by created_at desc, id desc
    offset 20
  );
  return null;
end;
$$;

create trigger push_subscriptions_cap
  after insert or update of user_id on public.push_subscriptions
  for each row execute function private.cap_push_subscriptions();

-- ----------------------------------------------------------- connected AIs
/** False for a token the OAuth server issued to a connected AI: those carry client_id. */
create function private.is_app_session()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'client_id', '') = '';
$$;

/** PostgREST runs this before every Data API request. */
create function private.check_request()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_app_session() then
    raise exception 'app_session_required' using errcode = '42501',
      hint = 'Tokens of connected apps work on /api/v1 and /mcp only.';
  end if;
end;
$$;

-- anon needs the schema to reach that check; it can't run anything else in it.
grant usage on schema private to anon;

alter role authenticator set pgrst.db_pre_request = 'private.check_request';
notify pgrst, 'reload config';

-- Storage doesn't go through PostgREST.
alter policy avatars_insert_own on storage.objects
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_app_session()));
alter policy avatars_update_own on storage.objects
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_app_session()))
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_app_session()));
alter policy avatars_delete_own on storage.objects
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_app_session()));
alter policy avatars_select_own on storage.objects
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_app_session()));

-- ------------------------------------------------------------------ grants
revoke execute on function
  private.series_parts(uuid), private.member_out(), private.join_series(uuid, uuid),
  private.cap_push_subscriptions(),
  private.carry_split(uuid, uuid, date), private.return_split(bigint),
  private.is_app_session(), private.check_request(),
  public.save_web_push(text, jsonb, text)
from public, anon;
grant execute on function private.carry_split(uuid, uuid, date), private.return_split(bigint) to authenticated, service_role;
grant execute on function private.is_app_session(), private.check_request() to anon, authenticated, service_role;
grant execute on function public.save_web_push(text, jsonb, text) to authenticated;
