-- F2 · Foundation: extensions, private schema, helpers shared by every table.
--
-- Conventions for every migration in this repo:
--   * ids are uuid v7 (time ordered) via private.uuid_v7()
--   * RLS on every table, explicit grants (auto_expose_new_tables = false)
--   * functions use `set search_path = ''` and fully qualified names
--   * anon gets nothing: the app never reads data without a session

create extension if not exists citext with schema extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Functions are executable by PUBLIC by default in Postgres, and Supabase
-- adds table/sequence defaults for anon. Flip all of that for objects created
-- from now on; every object grants exactly what it needs.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- uuid v7: 48-bit unix ms timestamp + random bits, version nibble 0111.
create function private.uuid_v7()
returns uuid
language sql
volatile
parallel safe
set search_path = ''
as $$
  select encode(
    set_bit(
      set_bit(
        overlay(
          uuid_send(gen_random_uuid())
          placing substring(int8send((extract(epoch from clock_timestamp()) * 1000)::bigint) from 3)
          from 1 for 6
        ),
        52, 1
      ),
      53, 1
    ),
    'hex'
  )::uuid;
$$;

-- True when the IANA zone exists. Marked immutable so it can back CHECK
-- constraints; tzdata never drops canonical zones in practice.
create function private.is_valid_tz(p_tz text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
begin
  if p_tz is null or p_tz = '' then
    return false;
  end if;
  perform now() at time zone p_tz;
  return true;
exception when others then
  return false;
end;
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

grant execute on function private.uuid_v7() to authenticated, service_role;
grant execute on function private.is_valid_tz(text) to authenticated, service_role;
