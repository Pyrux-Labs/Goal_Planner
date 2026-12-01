-- F8 · REST API + MCP.
--
-- Personal tokens and OAuth clients act as their user through api_call():
-- only service_role can call it, and it switches to the `authenticated` role
-- with that user's claims before dispatching, so RLS and the domain
-- functions apply exactly as for a signed-in session. The audit log records
-- the actor (token id / OAuth client id) and the idempotency key, which is
-- what the per-connection history and its undo buttons read.

create function public.api_call(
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
            select jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'color', g.color))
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
      return public.set_entry((a ->> 'item_id')::uuid, (a ->> 'occurrence')::date, a ->> 'status', (a ->> 'value')::numeric, a ->> 'note');
    when 'log_value' then
      return public.log_value((a ->> 'item_id')::uuid, (a ->> 'occurrence')::date, (a ->> 'value')::numeric, a ->> 'note');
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

revoke all on function public.api_call(uuid, text, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.api_call(uuid, text, text, text, text, jsonb, text) to service_role;

-- ------------------------------------------------------------ rate limit
-- Token bucket: refills `p_capacity` tokens every `p_period_seconds`.
-- Returns the tokens left after taking one, or -1 when empty.
create function public.rate_limit_take(p_bucket text, p_capacity integer, p_period_seconds integer)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_tokens numeric;
begin
  insert into public.rate_limits as r (bucket, tokens, updated_at)
  values (p_bucket, p_capacity, now())
  on conflict (bucket) do update
    set tokens = least(
          p_capacity::numeric,
          r.tokens + extract(epoch from now() - r.updated_at) * p_capacity / p_period_seconds
        ),
        updated_at = now()
  returning tokens into v_tokens;

  if v_tokens < 1 then
    return -1;
  end if;
  update public.rate_limits set tokens = tokens - 1 where bucket = p_bucket;
  return floor(v_tokens - 1)::integer;
end;
$$;

revoke all on function public.rate_limit_take(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_take(text, integer, integer) to service_role;

-- -------------------------------------------------------- tokens & clients
-- Sessions can't insert token rows (token_hash is never client-visible), so
-- creation goes through these definer functions bound to auth.uid().
create function public.create_personal_token(p_name text, p_scope text, p_hash text, p_prefix text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_id uuid;
begin
  if p_scope not in ('read', 'read_write') or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  if (select count(*) from public.personal_tokens where user_id = v_uid and revoked_at is null) >= 20 then
    raise exception 'too_many_tokens' using errcode = '22023';
  end if;
  insert into public.personal_tokens (user_id, name, token_hash, prefix, scopes)
  values (v_uid, p_name, p_hash, p_prefix, array[p_scope])
  returning id into v_id;
  return v_id;
end;
$$;

-- Called by the consent screen when the user approves an AI client.
create function public.upsert_ai_connection(p_client_id text, p_client_name text, p_access text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_id uuid;
begin
  if p_access not in ('read', 'read_write') then
    raise exception 'invalid_access' using errcode = '22023';
  end if;
  insert into public.ai_connections (user_id, client_id, client_name, access)
  values (v_uid, p_client_id, left(p_client_name, 120), p_access)
  on conflict (user_id, client_id) do update
    set client_name = excluded.client_name, access = excluded.access, revoked_at = null
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_personal_token(text, text, text, text) from public, anon;
revoke all on function public.upsert_ai_connection(text, text, text) from public, anon;
grant execute on function public.create_personal_token(text, text, text, text) to authenticated;
grant execute on function public.upsert_ai_connection(text, text, text) to authenticated;

-- What one connection (token id or OAuth client id) did, newest first, one
-- row per action: the settings page lists it with an undo button.
create function public.connection_history(p_actor_id text, p_limit integer default 30)
returns table (action_id bigint, action text, created_at timestamptz, rows integer, reverted boolean, title text)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    l.action_id,
    min(l.action),
    min(l.created_at),
    count(*)::integer,
    bool_or(l.reverted_at is not null),
    max(coalesce(l.after ->> 'title', l.before ->> 'title'))
  from public.audit_log l
  where l.user_id = (select auth.uid()) and l.actor_id = p_actor_id
  group by l.action_id
  order by l.action_id desc
  limit least(p_limit, 100);
$$;

grant execute on function public.connection_history(text, integer) to authenticated;

-- Old idempotency keys and empty buckets don't need to live forever.
select cron.schedule(
  'api-cleanup',
  '17 3 * * *',
  $$ delete from public.idempotency_keys where created_at < now() - interval '2 days';
     delete from public.rate_limits where updated_at < now() - interval '1 day'; $$
);
