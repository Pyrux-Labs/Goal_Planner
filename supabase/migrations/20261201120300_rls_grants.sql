-- F2 · Row level security and explicit grants for every table.
-- anon has no privileges at all. service_role (server jobs, webhooks) has all.

-- ----------------------------------------------------------------- helpers
-- SECURITY DEFINER so policies can look at items/item_members without
-- recursing through each other's policies. They only answer for auth.uid().
create function private.is_item_owner(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.items
    where id = p_item_id and user_id = (select auth.uid())
  );
$$;

create function private.can_access_item(p_item_id uuid)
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
    select 1 from public.item_members
    where item_id = p_item_id and user_id = (select auth.uid())
  );
$$;

create function private.is_goal_owner(p_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.goals
    where id = p_goal_id and user_id = (select auth.uid())
  );
$$;

grant execute on function private.is_item_owner(uuid) to authenticated;
grant execute on function private.can_access_item(uuid) to authenticated;
grant execute on function private.is_goal_owner(uuid) to authenticated;

-- ------------------------------------------------------------- enable RLS
alter table public.profiles enable row level security;
alter table public.goals enable row level security;
alter table public.items enable row level security;
alter table public.item_exceptions enable row level security;
alter table public.entries enable row level security;
alter table public.reminders enable row level security;
alter table public.reminder_jobs enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notifications enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.invites enable row level security;
alter table public.item_members enable row level security;
alter table public.reactions enable row level security;
alter table public.personal_tokens enable row level security;
alter table public.ai_connections enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.rate_limits enable row level security;
alter table public.purchases enable row level security;
alter table public.app_config enable row level security;

-- ------------------------------------------------------------------ grants
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.goals to authenticated;
grant select, insert, update, delete on public.items to authenticated;
grant select, insert, update, delete on public.item_exceptions to authenticated;
grant select, insert, update, delete on public.entries to authenticated;
grant select, insert, update, delete on public.reminders to authenticated;
grant select on public.reminder_jobs to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select, insert, update, delete on public.invites to authenticated;
grant select, insert, update, delete on public.item_members to authenticated;
grant select, insert, delete on public.reactions to authenticated;
-- token_hash is never readable from a session.
grant select (id, user_id, name, prefix, scopes, last_used_at, expires_at, revoked_at, created_at)
  on public.personal_tokens to authenticated;
grant update (name, revoked_at) on public.personal_tokens to authenticated;
grant delete on public.personal_tokens to authenticated;
grant select, delete on public.ai_connections to authenticated;
grant update (access, revoked_at) on public.ai_connections to authenticated;
grant select on public.purchases to authenticated;
grant select on public.entitlements to authenticated;
grant select on public.app_config to authenticated;
-- idempotency_keys, rate_limits: server only (service_role).

-- ---------------------------------------------------------------- policies
-- profiles
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- goals
create policy goals_all_own on public.goals for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (metric_item_id is null or private.is_item_owner(metric_item_id))
  );

-- items: owner, or member of a shared item (read only for members)
create policy items_select on public.items for select to authenticated
  using (user_id = (select auth.uid()) or private.can_access_item(id));
create policy items_insert on public.items for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (goal_id is null or private.is_goal_owner(goal_id))
    and (split_from is null or private.is_item_owner(split_from))
  );
create policy items_update on public.items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (goal_id is null or private.is_goal_owner(goal_id))
  );
create policy items_delete on public.items for delete to authenticated
  using (user_id = (select auth.uid()));

-- item_exceptions: only the item owner shapes the series
create policy item_exceptions_select on public.item_exceptions for select to authenticated
  using (private.can_access_item(item_id));
create policy item_exceptions_write on public.item_exceptions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_item_owner(item_id));
create policy item_exceptions_update on public.item_exceptions for update to authenticated
  using (private.is_item_owner(item_id))
  with check (user_id = (select auth.uid()) and private.is_item_owner(item_id));
create policy item_exceptions_delete on public.item_exceptions for delete to authenticated
  using (private.is_item_owner(item_id));

-- entries: each user writes their own; everyone on the item can read them
create policy entries_select on public.entries for select to authenticated
  using (user_id = (select auth.uid()) or private.can_access_item(item_id));
create policy entries_insert on public.entries for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_access_item(item_id));
create policy entries_update on public.entries for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_access_item(item_id));
create policy entries_delete on public.entries for delete to authenticated
  using (user_id = (select auth.uid()));

-- reminders
create policy reminders_all_own on public.reminders for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_access_item(item_id));
create policy reminder_jobs_select_own on public.reminder_jobs for select to authenticated
  using (user_id = (select auth.uid()));

-- push / notifications
create policy push_subscriptions_all_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- social
create policy friendships_select on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
create policy friendships_insert on public.friendships for insert to authenticated
  with check (requester_id = (select auth.uid()) and status = 'pending');
create policy friendships_update on public.friendships for update to authenticated
  using (addressee_id = (select auth.uid()))
  with check (addressee_id = (select auth.uid()));
create policy friendships_delete on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

create policy blocks_all_own on public.blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

create policy invites_all_own on public.invites for all to authenticated
  using (inviter_id = (select auth.uid()))
  with check (inviter_id = (select auth.uid()) and (item_id is null or private.is_item_owner(item_id)));

create policy item_members_select on public.item_members for select to authenticated
  using (user_id = (select auth.uid()) or private.can_access_item(item_id));
create policy item_members_owner_write on public.item_members for insert to authenticated
  with check (private.is_item_owner(item_id));
create policy item_members_update on public.item_members for update to authenticated
  using (user_id = (select auth.uid()) or private.is_item_owner(item_id))
  with check (user_id = (select auth.uid()) or private.is_item_owner(item_id));
create policy item_members_delete on public.item_members for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_item_owner(item_id));

create policy reactions_select on public.reactions for select to authenticated
  using ((select auth.uid()) in (from_user_id, to_user_id));
create policy reactions_insert on public.reactions for insert to authenticated
  with check (from_user_id = (select auth.uid()) and private.can_access_item(item_id));
create policy reactions_delete on public.reactions for delete to authenticated
  using (from_user_id = (select auth.uid()));

-- AI / API
create policy personal_tokens_own on public.personal_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_connections_own on public.ai_connections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- payments / config
create policy purchases_select_own on public.purchases for select to authenticated
  using (user_id = (select auth.uid()));
create policy app_config_read on public.app_config for select to authenticated
  using (true);
