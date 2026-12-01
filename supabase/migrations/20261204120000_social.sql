-- F9 · Social: friends, blocks, invite links, shared items, feed, kudos and
-- "X already did it" pushes.
--
-- Visibility rules (every case has a pgTAP test in 070_social):
--   * Blocking hides both people from each other everywhere (search, profile,
--     feed, kudos) and drops the friendship and shared memberships.
--   * An item is seen by its owner and members. With visibility 'friends' the
--     friends of the owner or of any member also see its activity (feed,
--     profile). 'members' keeps it inside the item; 'private' is owner only
--     (sharing an item turns 'private' into 'members').
--   * Other people's profiles never expose timezone, quiet hours or email:
--     only id, username, display name and avatar, through functions.

-- ----------------------------------------------------------------- helpers
create function private.blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create function private.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships
    where least(requester_id, addressee_id) = least(a, b)
      and greatest(requester_id, addressee_id) = greatest(a, b)
      and status = 'accepted'
  ) and not private.blocked_between(a, b);
$$;

/** People on an item: the owner plus members. */
create function private.item_people(p_item_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select user_id from public.items where id = p_item_id
  union
  select user_id from public.item_members where item_id = p_item_id;
$$;

/** Can the current user see this item's activity (feed, kudos)? */
create function private.can_view_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.items i
    where i.id = p_item_id
      and i.deleted_at is null
      and (
        private.can_access_item(i.id)
        or (
          i.visibility = 'friends'
          and exists (
            select 1 from private.item_people(i.id) p (user_id)
            where private.are_friends(p.user_id, (select auth.uid()))
          )
        )
      )
  );
$$;

grant execute on function private.blocked_between(uuid, uuid) to authenticated, service_role;
grant execute on function private.are_friends(uuid, uuid) to authenticated, service_role;
grant execute on function private.item_people(uuid) to authenticated, service_role;
grant execute on function private.can_view_item(uuid) to authenticated, service_role;

-- Make the owner a member row too (role owner) so "notify" works for them.
create function private.ensure_owner_member(p_item_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.item_members (item_id, user_id, role)
  select id, user_id, 'owner' from public.items where id = p_item_id
  on conflict (item_id, user_id) do nothing;
  update public.items set visibility = 'members'
  where id = p_item_id and visibility = 'private';
$$;

-- ------------------------------------------------------------------ people
create function public.search_profiles(p_query text)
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
    and p.username::text like v_q || '%'
    and not private.blocked_between(p.id, v_uid)
  order by p.username = v_q desc, p.username
  limit 10;
end;
$$;

/** Friends and pending requests, both directions. */
create function public.list_friends()
returns table (friendship_id uuid, user_id uuid, username text, display_name text, avatar_path text, relation text, since timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, p.id, p.username::text, p.display_name, p.avatar_path,
    case when f.status = 'accepted' then 'friend'
         when f.requester_id = (select auth.uid()) then 'outgoing'
         else 'incoming' end,
    coalesce(f.responded_at, f.created_at)
  from public.friendships f
  join public.profiles p
    on p.id = case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end
  where (select auth.uid()) in (f.requester_id, f.addressee_id)
    and not private.blocked_between(f.requester_id, f.addressee_id)
  order by f.status = 'accepted', coalesce(f.responded_at, f.created_at) desc;
$$;

/** Users I blocked (to unblock them). */
create function public.list_blocked()
returns table (user_id uuid, username text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username::text, p.display_name
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = (select auth.uid())
  order by b.created_at desc;
$$;

create function private.profile_id_visible(p_username text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_id uuid;
begin
  select id into v_id from public.profiles where username = p_username::extensions.citext;
  if v_id is null or private.blocked_between(v_id, v_uid) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

/**
 * Returns 'requested', 'accepted' (they had asked me first) or 'already'.
 * Unknown and blocked users look the same: P0002.
 */
create function public.send_friend_request(p_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_other uuid := private.profile_id_visible(p_username);
  v_f public.friendships;
begin
  if v_other = v_uid then
    raise exception 'self' using errcode = '22023';
  end if;
  select * into v_f from public.friendships
  where least(requester_id, addressee_id) = least(v_uid, v_other)
    and greatest(requester_id, addressee_id) = greatest(v_uid, v_other)
  for update;
  if found then
    if v_f.status = 'accepted' then return 'already'; end if;
    if v_f.requester_id = v_uid then return 'requested'; end if;
    update public.friendships set status = 'accepted', responded_at = now() where id = v_f.id;
    return 'accepted';
  end if;
  insert into public.friendships (requester_id, addressee_id) values (v_uid, v_other);
  return 'requested';
end;
$$;

create function public.respond_friend_request(p_friendship_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  if p_accept then
    update public.friendships set status = 'accepted', responded_at = now()
    where id = p_friendship_id and addressee_id = v_uid and status = 'pending';
  else
    delete from public.friendships
    where id = p_friendship_id and addressee_id = v_uid and status = 'pending';
  end if;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;
end;
$$;

/** Unfriend, cancel my request or decline theirs. */
create function public.remove_friend(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.friendships
  where least(requester_id, addressee_id) = least(p_user_id, (select auth.uid()))
    and greatest(requester_id, addressee_id) = greatest(p_user_id, (select auth.uid()));
$$;

create function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  if p_user_id = v_uid then
    raise exception 'self' using errcode = '22023';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (v_uid, p_user_id)
  on conflict do nothing;
  perform public.remove_friend(p_user_id);
  -- Out of each other's shared items, kudos gone.
  delete from public.item_members m using public.items i
  where i.id = m.item_id
    and ((i.user_id = v_uid and m.user_id = p_user_id) or (i.user_id = p_user_id and m.user_id = v_uid));
  delete from public.reactions
  where (from_user_id = v_uid and to_user_id = p_user_id) or (from_user_id = p_user_id and to_user_id = v_uid);
end;
$$;

create function public.unblock_user(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.blocks where blocker_id = (select auth.uid()) and blocked_id = p_user_id;
$$;

/**
 * Someone's public card. Items (with visibility 'friends') and the 30-day
 * count of done days only for friends.
 */
create function public.profile_card(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_id uuid := private.profile_id_visible(p_username);
  v_relation text;
  v_f public.friendships;
begin
  select * into v_f from public.friendships
  where least(requester_id, addressee_id) = least(v_uid, v_id)
    and greatest(requester_id, addressee_id) = greatest(v_uid, v_id);
  v_relation := case
    when v_id = v_uid then 'self'
    when v_f.status = 'accepted' then 'friend'
    when v_f.status = 'pending' and v_f.requester_id = v_uid then 'outgoing'
    when v_f.status = 'pending' then 'incoming'
    else 'none' end;

  return (
    select jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'display_name', p.display_name,
      'avatar_path', p.avatar_path,
      'relation', v_relation,
      'friendship_id', v_f.id,
      'friends', (
        select count(*) from public.friendships f
        where p.id in (f.requester_id, f.addressee_id) and f.status = 'accepted'
      ),
      'items', case when v_relation in ('friend', 'self') then coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', i.id, 'title', i.title, 'kind', i.kind,
          'done_30d', (
            select count(*) from public.entries e
            where e.item_id = i.id and e.user_id = p.id and e.status = 'done'
              and e.occurrence_date > current_date - 30
          )
        ) order by i.created_at)
        from public.items i
        where i.user_id = p.id and i.deleted_at is null and i.visibility = 'friends'
      ), '[]'::jsonb) else '[]'::jsonb end
    )
    from public.profiles p where p.id = v_id
  );
end;
$$;

-- ----------------------------------------------------------------- invites
/** What an invite link is about, for the landing screen (null = invalid). */
create function public.invite_preview(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', v.kind,
    'inviter_username', p.username,
    'inviter_name', coalesce(p.display_name, p.username::text),
    'item_title', i.title,
    'own', v.inviter_id = (select auth.uid())
  )
  from public.invites v
  join public.profiles p on p.id = v.inviter_id
  left join public.items i on i.id = v.item_id
  where v.token_hash = p_token_hash
    and v.revoked_at is null
    and v.expires_at > now()
    and v.uses < v.max_uses
    and (v.item_id is null or i.deleted_at is null)
    and not private.blocked_between(v.inviter_id, (select auth.uid()));
$$;

create function public.accept_invite(p_token_hash text)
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
    perform private.ensure_owner_member(v.item_id);
    insert into public.item_members (item_id, user_id, role) values (v.item_id, v_uid, 'member')
    on conflict (item_id, user_id) do nothing;
  end if;

  update public.invites set uses = uses + 1 where id = v.id;
  return jsonb_build_object('kind', v.kind, 'item_id', v.item_id);
end;
$$;

-- ------------------------------------------------------------ shared items
/** The owner adds a friend to an item. */
create function public.share_item(p_item_id uuid, p_user_id uuid)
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
  perform private.ensure_owner_member(p_item_id);
  insert into public.item_members (item_id, user_id, role) values (p_item_id, p_user_id, 'member')
  on conflict (item_id, user_id) do nothing;
end;
$$;

/** Owner and members of an item I can access, with public profile fields. */
create function public.item_people_list(p_item_id uuid)
returns table (user_id uuid, username text, display_name text, avatar_path text, role text, notify boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username::text, p.display_name, p.avatar_path,
    coalesce(m.role, 'owner'), coalesce(m.notify, true)
  from private.item_people(p_item_id) x (user_id)
  join public.profiles p on p.id = x.user_id
  left join public.item_members m on m.item_id = p_item_id and m.user_id = x.user_id
  where private.can_access_item(p_item_id)
  order by coalesce(m.role, 'owner') = 'owner' desc, p.username;
$$;

-- ---------------------------------------------------------------- feed
/**
 * Recent done entries by other people on items I can view: friends' items
 * with visibility 'friends', and items shared with me (unless private).
 */
create function public.friend_feed(p_limit integer default 30, p_before timestamptz default null)
returns table (
  item_id uuid, item_title text, item_kind text, unit text,
  user_id uuid, username text, display_name text, avatar_path text,
  occurrence_date date, value numeric, at timestamptz,
  kudos bigint, kudoed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.title, i.kind, i.unit,
    p.id, p.username::text, p.display_name, p.avatar_path,
    e.occurrence_date, e.value, e.updated_at,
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

-- Kudos only on activity you can see, to someone who did it, never yourself.
create function private.can_kudos(p_item_id uuid, p_to uuid, p_occurrence date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_to <> (select auth.uid())
    and private.can_view_item(p_item_id)
    and not private.blocked_between(p_to, (select auth.uid()))
    and exists (
      select 1 from public.entries
      where item_id = p_item_id and user_id = p_to and occurrence_date = p_occurrence and status = 'done'
    );
$$;

grant execute on function private.can_kudos(uuid, uuid, date) to authenticated;

drop policy reactions_insert on public.reactions;
create policy reactions_insert on public.reactions for insert to authenticated
  with check (from_user_id = (select auth.uid()) and private.can_kudos(item_id, to_user_id, occurrence_date));

-- Blocked people can't send friend requests by inserting directly either.
drop policy friendships_insert on public.friendships;
create policy friendships_insert on public.friendships for insert to authenticated
  with check (
    requester_id = (select auth.uid()) and status = 'pending'
    and not private.blocked_between(requester_id, addressee_id)
  );

-- Owners add members through share_item / accept_invite (friendship and
-- block checks); no direct inserts.
drop policy item_members_owner_write on public.item_members;

-- ------------------------------------------------------ "X already did it"
create table public.social_pushes (
  id uuid primary key default private.uuid_v7(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  occurrence_date date not null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  -- At most one per shared habit per day for each recipient.
  unique (recipient_id, item_id, occurrence_date)
);

create index social_pushes_pending_idx on public.social_pushes (created_at) where claimed_at is null;
create index social_pushes_actor_id_idx on public.social_pushes (actor_id);
create index social_pushes_item_id_idx on public.social_pushes (item_id);

alter table public.social_pushes enable row level security;
grant all on public.social_pushes to service_role;

create function private.queue_social_pushes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'done' or (tg_op = 'UPDATE' and old.status = 'done') then
    return new;
  end if;
  -- Only fresh activity (no pushes for back-filled days).
  if new.occurrence_date < current_date - 1 then
    return new;
  end if;
  insert into public.social_pushes (recipient_id, actor_id, item_id, occurrence_date)
  select m.user_id, new.user_id, new.item_id, new.occurrence_date
  from public.item_members m
  where m.item_id = new.item_id
    and m.user_id <> new.user_id
    and m.notify
    and not private.blocked_between(m.user_id, new.user_id)
  on conflict (recipient_id, item_id, occurrence_date) do nothing;
  return new;
end;
$$;

create trigger entries_social_pushes after insert or update of status on public.entries
  for each row execute function private.queue_social_pushes();

/** The job claims pending pushes with what it needs to word and time them. */
create function public.claim_social_pushes(p_limit integer default 200)
returns table (
  id uuid, recipient_id uuid, item_id uuid, occurrence_date date, created_at timestamptz,
  actor_name text, item_title text, locale text, timezone text, quiet_start time, quiet_end time
)
language sql
security definer
set search_path = ''
as $$
  with picked as (
    select s.id from public.social_pushes s
    where s.claimed_at is null
    order by s.created_at
    limit p_limit
    for update skip locked
  ), claimed as (
    update public.social_pushes s set claimed_at = now()
    from picked where s.id = picked.id
    returning s.*
  )
  select c.id, c.recipient_id, c.item_id, c.occurrence_date, c.created_at,
    coalesce(a.display_name, a.username::text, '?'), i.title, r.locale, r.timezone, r.quiet_start, r.quiet_end
  from claimed c
  join public.profiles a on a.id = c.actor_id
  join public.profiles r on r.id = c.recipient_id
  join public.items i on i.id = c.item_id;
$$;

revoke execute on function public.claim_social_pushes(integer) from public, anon, authenticated;
grant execute on function public.claim_social_pushes(integer) to service_role;

select cron.schedule(
  'social-cleanup',
  '23 3 * * *',
  $$delete from public.social_pushes where created_at < now() - interval '7 days'$$
);

-- --------------------------------------------------------------- grants
revoke execute on function
  public.search_profiles(text), public.list_friends(), public.list_blocked(),
  public.send_friend_request(text), public.respond_friend_request(uuid, boolean),
  public.remove_friend(uuid), public.block_user(uuid), public.unblock_user(uuid),
  public.profile_card(text), public.invite_preview(text), public.accept_invite(text),
  public.share_item(uuid, uuid), public.item_people_list(uuid), public.friend_feed(integer, timestamptz)
from public, anon;
grant execute on function
  public.search_profiles(text), public.list_friends(), public.list_blocked(),
  public.send_friend_request(text), public.respond_friend_request(uuid, boolean),
  public.remove_friend(uuid), public.block_user(uuid), public.unblock_user(uuid),
  public.profile_card(text), public.invite_preview(text), public.accept_invite(text),
  public.share_item(uuid, uuid), public.item_people_list(uuid), public.friend_feed(integer, timestamptz)
to authenticated;
