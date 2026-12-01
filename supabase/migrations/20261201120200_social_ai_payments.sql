-- F2 · Supporting tables: push, notifications, social, AI access, payments,
-- runtime config. Policies here are the safe minimum; F8–F10 add the flows.

-- -------------------------------------------------------------------- push
create table public.push_subscriptions (
  id uuid primary key default private.uuid_v7(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('webpush', 'expo')),
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  keys jsonb,
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

create table public.notifications (
  id uuid primary key default private.uuid_v7(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (char_length(type) <= 40),
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

-- ------------------------------------------------------------------ social
create table public.friendships (
  id uuid primary key default private.uuid_v7(),
  requester_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friendships_not_self check (requester_id <> addressee_id)
);

create unique index friendships_pair_idx on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_requester_id_idx on public.friendships (requester_id);
create index friendships_addressee_id_idx on public.friendships (addressee_id);

create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create index blocks_blocked_id_idx on public.blocks (blocked_id);

create table public.invites (
  id uuid primary key default private.uuid_v7(),
  inviter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('friend', 'item')),
  item_id uuid references public.items (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '14 days',
  max_uses integer not null default 1 check (max_uses between 1 and 50),
  uses integer not null default 0 check (uses >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint invites_item_kind check ((kind = 'item') = (item_id is not null))
);

create index invites_inviter_id_idx on public.invites (inviter_id);
create index invites_item_id_idx on public.invites (item_id);

create table public.item_members (
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  notify boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (item_id, user_id)
);

create index item_members_user_id_idx on public.item_members (user_id);

create table public.reactions (
  id uuid primary key default private.uuid_v7(),
  from_user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  to_user_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  occurrence_date date not null,
  kind text not null default 'kudos' check (kind in ('kudos')),
  created_at timestamptz not null default now(),
  unique (from_user_id, to_user_id, item_id, occurrence_date, kind)
);

create index reactions_to_user_id_idx on public.reactions (to_user_id);
create index reactions_item_id_idx on public.reactions (item_id);

-- ------------------------------------------------------------------ AI/API
create table public.personal_tokens (
  id uuid primary key default private.uuid_v7(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  token_hash text not null unique,
  prefix text not null check (char_length(prefix) <= 16),
  scopes text[] not null default '{read}' check (scopes <@ array['read', 'read_write']),
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index personal_tokens_user_id_idx on public.personal_tokens (user_id);

create table public.ai_connections (
  id uuid primary key default private.uuid_v7(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  client_id text not null check (char_length(client_id) <= 200),
  client_name text check (char_length(client_name) <= 120),
  access text not null default 'read' check (access in ('read', 'read_write')),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create table public.idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key text not null check (char_length(key) between 8 and 200),
  request_hash text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index idempotency_keys_created_at_idx on public.idempotency_keys (created_at);

create table public.rate_limits (
  bucket text primary key,
  tokens numeric not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- payments
create table public.purchases (
  id uuid primary key default private.uuid_v7(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('mercadopago', 'polar', 'revenuecat')),
  provider_ref text not null,
  product text not null check (product in ('annual_stats')),
  amount numeric,
  currency text check (char_length(currency) = 3),
  status text not null check (status in ('pending', 'paid', 'refunded')),
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);

create index purchases_user_id_idx on public.purchases (user_id);

create trigger purchases_updated_at before update on public.purchases
  for each row execute function private.set_updated_at();

create view public.entitlements
with (security_invoker = true)
as
  select distinct user_id, product as entitlement
  from public.purchases
  where status = 'paid';

-- Runtime flags changeable without a deploy (e.g. paywall_enabled).
create table public.app_config (
  key text primary key check (key ~ '^[a-z_]{2,60}$'),
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

create trigger app_config_updated_at before update on public.app_config
  for each row execute function private.set_updated_at();

insert into public.app_config (key, value, description) values
  ('paywall_enabled', 'false', 'When false, paid features (annual stats) are open to everyone.');

-- Server-side entitlement check used by stats (F6) and the API.
create function public.has_entitlement(p_entitlement text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce((select (value)::boolean from public.app_config where key = 'paywall_enabled'), false) is false
    or exists (
      select 1 from public.entitlements
      where user_id = (select auth.uid()) and entitlement = p_entitlement
    );
$$;

grant execute on function public.has_entitlement(text) to authenticated, service_role;
