-- F3 · Account: avatars bucket (Storage RLS) and account deletion.

-- Avatars: public read (shown to friends in F9), 512 KB, already resized to
-- 256 px WebP in the browser. Each user writes only under "<uid>/".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp', 'image/png', 'image/jpeg']);

create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_select_own on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- avatar_path must point into the user's own folder.
alter table public.profiles
  add constraint profiles_avatar_path_own check (avatar_path is null or avatar_path like id::text || '/%');

-- Deletes the caller's account: auth user → profile → every row (cascade),
-- plus the audit trail (no FK on purpose). Storage files are removed by the
-- Server Action through the Storage API first (Supabase blocks deleting
-- storage.objects rows directly).
create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  delete from public.audit_log where user_id = v_uid;
  delete from public.idempotency_keys where user_id = v_uid;
  delete from auth.users where id = v_uid;
  -- Rows the cascade wrote into the audit log while deleting.
  delete from public.audit_log where user_id = v_uid;
end;
$$;

revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- Username availability without exposing other profiles.
create function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_username ~ '^[a-z0-9_]{3,30}$'
    and not exists (
      select 1 from public.profiles
      where username = p_username::extensions.citext and id <> (select auth.uid())
    );
$$;

revoke execute on function public.username_available(text) from public, anon;
grant execute on function public.username_available(text) to authenticated;
