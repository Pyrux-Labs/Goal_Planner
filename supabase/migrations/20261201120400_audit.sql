-- F2 · Audit log + undo.
-- A generic AFTER trigger records before/after, the actor and the
-- idempotency key. Every domain function starts an action
-- (private.begin_action) and all rows it writes share that action_id, which
-- is what the API returns and undo() takes. Writes outside a domain function
-- are grouped by transaction (negative txid).
--
-- The API/MCP layer sets these per transaction (set_config(..., true)):
--   app.actor_kind  user | token | oauth | system
--   app.actor_id    token id / OAuth client id
--   app.idempotency_key

create sequence private.action_id_seq;
grant usage on sequence private.action_id_seq to authenticated, service_role;

create function private.begin_action(p_name text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint := nextval('private.action_id_seq');
begin
  perform set_config('app.action_id', v_id::text, true);
  perform set_config('app.action', p_name, true);
  return v_id;
end;
$$;

create table public.audit_log (
  id bigint generated always as identity primary key,
  action_id bigint not null,
  -- No FK: rows outlive cascaded deletes; account deletion purges them.
  user_id uuid not null,
  actor_kind text not null check (actor_kind in ('user', 'token', 'oauth', 'system')),
  actor_id text,
  action text not null,
  op text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  row_id uuid not null,
  before jsonb,
  after jsonb,
  idempotency_key text,
  reverted_at timestamptz,
  created_at timestamptz not null default now()
);

create index audit_log_user_created_idx on public.audit_log (user_id, created_at desc);
create index audit_log_action_id_idx on public.audit_log (action_id);
create index audit_log_row_idx on public.audit_log (table_name, row_id, id);

alter table public.audit_log enable row level security;
grant select on public.audit_log to authenticated;
grant all on public.audit_log to service_role;
create policy audit_log_select_own on public.audit_log for select to authenticated
  using (user_id = (select auth.uid()));

create function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;

  insert into public.audit_log
    (action_id, user_id, actor_kind, actor_id, action, op, table_name, row_id, before, after, idempotency_key)
  values (
    coalesce(nullif(current_setting('app.action_id', true), '')::bigint, -txid_current()),
    coalesce(v_uid, (v_row ->> 'user_id')::uuid),
    coalesce(
      nullif(current_setting('app.actor_kind', true), ''),
      case when v_uid is null then 'system' else 'user' end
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

create trigger goals_audit after insert or update or delete on public.goals
  for each row execute function private.audit_row();
create trigger items_audit after insert or update or delete on public.items
  for each row execute function private.audit_row();
create trigger item_exceptions_audit after insert or update or delete on public.item_exceptions
  for each row execute function private.audit_row();
create trigger entries_audit after insert or update or delete on public.entries
  for each row execute function private.audit_row();
create trigger reminders_audit after insert or update or delete on public.reminders
  for each row execute function private.audit_row();

-- Marks an action as reverted. Definer because sessions cannot write the log.
create function private.mark_action_reverted(p_action_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.audit_log
  set reverted_at = now()
  where action_id = p_action_id and user_id = (select auth.uid());
$$;

grant execute on function private.mark_action_reverted(bigint) to authenticated;

-- Writable (non-generated) columns of a public table, except id.
create function private.writable_columns(p_table text)
returns text[]
language sql
stable
set search_path = ''
as $$
  select array_agg(quote_ident(a.attname) order by a.attnum)
  from pg_catalog.pg_attribute a
  where a.attrelid = ('public.' || quote_ident(p_table))::regclass
    and a.attnum > 0
    and not a.attisdropped
    and a.attgenerated = ''
    and a.attname <> 'id';
$$;

grant execute on function private.writable_columns(text) to authenticated;

-- Reverts every row change of an action, as long as nothing touched those
-- rows afterwards. Runs with the caller's privileges, so RLS still applies.
-- Returns the action id of the undo itself (which can be undone too).
create function public.undo(p_action_id bigint)
returns jsonb
language plpgsql
security invoker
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

  v_action := private.begin_action('undo');

  -- Updates and inserts newest first; deleted rows come back parents first.
  for a in
    select *
    from public.audit_log
    where action_id = p_action_id
    order by
      (op = 'DELETE'),
      case when op = 'DELETE' then
        case table_name when 'goals' then 1 when 'items' then 2 else 3 end
      end,
      case when op = 'DELETE' then id end,
      id desc
  loop
    v_cols := private.writable_columns(a.table_name);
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
      ) using a.before;
    end if;
  end loop;

  perform private.mark_action_reverted(p_action_id);
  return jsonb_build_object('action_id', v_action);
end;
$$;

grant execute on function public.undo(bigint) to authenticated, service_role;
