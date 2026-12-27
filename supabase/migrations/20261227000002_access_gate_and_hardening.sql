-- ============================================================================
-- ME — Access Gate, Privilege-Escalation Guards, Strict Authorized-Only RLS,
-- Brute-Force Lockout & Mistral AI Server-Side Rate Limiting
-- NOTE: No secret key or hash is ever stored in this public migration file.
--       The bcrypt hash is provisioned directly into private.app_access_gate
--       on the private Supabase instance.
-- ============================================================================

-- 1. Private gate, brute-force attempt log, and AI rate-limit log tables
create table if not exists private.app_access_gate (
  id smallint primary key default 1 check (id = 1),
  key_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists private.access_attempts (
  id bigint generated always as identity primary key,
  attempt_scope text not null,
  succeeded boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists access_attempts_scope_created_idx
  on private.access_attempts (attempt_scope, created_at desc);

create table if not exists private.ai_rate_limits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists ai_rate_limits_user_created_idx
  on private.ai_rate_limits (user_id, created_at desc);

-- Ensure private schema and tables are completely inaccessible to API roles
revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;

-- 2. Add server-managed authorization flag to profiles
alter table public.profiles
  add column if not exists is_authorized boolean not null default false;

-- 3. Privilege-escalation protection triggers on public.profiles
create or replace function private.guard_profile_insert_authorization()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('me.allow_auth_elevation', true), '') <> 'on' then
    new.is_authorized := false;
  end if;
  return new;
end;
$$;

create or replace function private.guard_profile_update_authorization()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_authorized is distinct from old.is_authorized
     and coalesce(current_setting('me.allow_auth_elevation', true), '') <> 'on' then
    raise exception 'Authorization status cannot be modified directly.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function private.guard_profile_insert_authorization() from public, anon, authenticated;
revoke execute on function private.guard_profile_update_authorization() from public, anon, authenticated;

drop trigger if exists trg_guard_profile_insert_auth on public.profiles;
create trigger trg_guard_profile_insert_auth
  before insert on public.profiles
  for each row execute function private.guard_profile_insert_authorization();

drop trigger if exists trg_guard_profile_update_auth on public.profiles;
create trigger trg_guard_profile_update_auth
  before update on public.profiles
  for each row execute function private.guard_profile_update_authorization();

-- 4. Authorized-user helper for RLS (only checks current auth.uid())
create or replace function private.is_authorized_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_authorized = true
  );
$$;

revoke execute on function private.is_authorized_user() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_authorized_user() to authenticated;

-- 5. Hardened RPC: pre-auth access key verification with brute-force lockout
create or replace function public.verify_me_access_key(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_recent_fails integer;
  v_matched boolean := false;
  v_max_fails constant integer := 6;
begin
  -- Prune stale attempts older than 24 hours
  delete from private.access_attempts
  where created_at < now() - interval '24 hours';

  -- Check 15-minute lockout window
  select count(*)
    into v_recent_fails
  from private.access_attempts
  where attempt_scope = 'gate'
    and succeeded = false
    and created_at > now() - interval '15 minutes';

  if v_recent_fails >= v_max_fails then
    return jsonb_build_object(
      'ok', false,
      'locked', true,
      'retry_after_minutes', 15
    );
  end if;

  select key_hash into v_hash from private.app_access_gate where id = 1;
  if v_hash is null then
    return jsonb_build_object(
      'ok', false,
      'locked', false,
      'error', 'gate_not_configured'
    );
  end if;

  if p_key is not null and char_length(trim(p_key)) between 4 and 128 then
    v_matched := (extensions.crypt(trim(p_key), v_hash) = v_hash);
  end if;

  insert into private.access_attempts (attempt_scope, succeeded)
  values ('gate', v_matched);

  if v_matched then
    return jsonb_build_object('ok', true, 'locked', false);
  end if;

  return jsonb_build_object(
    'ok', false,
    'locked', (v_recent_fails + 1) >= v_max_fails,
    'remaining', greatest(0, v_max_fails - (v_recent_fails + 1))
  );
end;
$$;

revoke execute on function public.verify_me_access_key(text) from public;
grant execute on function public.verify_me_access_key(text) to anon, authenticated;

-- 6. Hardened RPC: authorize signed-in account with server-side bcrypt verification
create or replace function public.authorize_me_account(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_hash text;
  v_recent_fails integer;
  v_matched boolean := false;
  v_scope text;
  v_max_fails constant integer := 6;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'authorized', false, 'error', 'unauthenticated');
  end if;

  v_scope := 'user:' || v_uid::text;

  delete from private.access_attempts
  where created_at < now() - interval '24 hours';

  select count(*)
    into v_recent_fails
  from private.access_attempts
  where attempt_scope in ('gate', v_scope)
    and succeeded = false
    and created_at > now() - interval '15 minutes';

  if v_recent_fails >= v_max_fails then
    return jsonb_build_object(
      'ok', false,
      'authorized', false,
      'locked', true,
      'retry_after_minutes', 15
    );
  end if;

  select key_hash into v_hash from private.app_access_gate where id = 1;
  if v_hash is null then
    return jsonb_build_object('ok', false, 'authorized', false, 'error', 'gate_not_configured');
  end if;

  if p_key is not null and char_length(trim(p_key)) between 4 and 128 then
    v_matched := (extensions.crypt(trim(p_key), v_hash) = v_hash);
  end if;

  insert into private.access_attempts (attempt_scope, succeeded)
  values (v_scope, v_matched);

  if not v_matched then
    return jsonb_build_object(
      'ok', false,
      'authorized', false,
      'locked', (v_recent_fails + 1) >= v_max_fails,
      'remaining', greatest(0, v_max_fails - (v_recent_fails + 1))
    );
  end if;

  perform set_config('me.allow_auth_elevation', 'on', true);

  insert into public.profiles (id, is_authorized)
  values (v_uid, true)
  on conflict (id) do update
    set is_authorized = true,
        updated_at = now();

  return jsonb_build_object('ok', true, 'authorized', true, 'locked', false);
end;
$$;

revoke execute on function public.authorize_me_account(text) from public, anon;
grant execute on function public.authorize_me_account(text) to authenticated;

-- 7. Server-side Mistral AI rate limiter (max 25 requests / 10 minutes per authorized user)
create or replace function public.consume_ai_rate_limit()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null or not private.is_authorized_user() then
    return false;
  end if;

  delete from private.ai_rate_limits
  where created_at < now() - interval '1 hour';

  select count(*)
    into v_count
  from private.ai_rate_limits
  where user_id = v_uid
    and created_at > now() - interval '10 minutes';

  if v_count >= 25 then
    return false;
  end if;

  insert into private.ai_rate_limits (user_id) values (v_uid);
  return true;
end;
$$;

revoke execute on function public.consume_ai_rate_limit() from public, anon;
grant execute on function public.consume_ai_rate_limit() to authenticated;

-- 8. Tighten ALL RLS policies so ONLY authorized users can access ANY data or files
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id and (select private.is_authorized_user()))
  with check ((select auth.uid()) = id and (select private.is_authorized_user()));

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated
  using ((select auth.uid()) = id and (select private.is_authorized_user()));

do $$
declare
  tbl text;
begin
  for tbl in
    select unnest(array[
      'categories', 'projects', 'ideas', 'goals', 'goal_projects',
      'milestones', 'tasks', 'transactions', 'subscriptions',
      'activity_entries', 'ai_conversations', 'ai_messages'
    ])
  loop
    execute format('drop policy if exists "%s_select_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%s_select_own" on public.%I for select to authenticated using ((select auth.uid()) = user_id and (select private.is_authorized_user()));',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_insert_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%s_insert_own" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id and (select private.is_authorized_user()));',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_update_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%s_update_own" on public.%I for update to authenticated using ((select auth.uid()) = user_id and (select private.is_authorized_user())) with check ((select auth.uid()) = user_id and (select private.is_authorized_user()));',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_delete_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%s_delete_own" on public.%I for delete to authenticated using ((select auth.uid()) = user_id and (select private.is_authorized_user()));',
      tbl, tbl
    );
  end loop;
end $$;

-- Tighten Storage RLS so unauthorized accounts cannot read or upload files
drop policy if exists "me_attachments_select_own" on storage.objects;
create policy "me_attachments_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_authorized_user())
  );

drop policy if exists "me_attachments_insert_own" on storage.objects;
create policy "me_attachments_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_authorized_user())
  );

drop policy if exists "me_attachments_update_own" on storage.objects;
create policy "me_attachments_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_authorized_user())
  )
  with check (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_authorized_user())
  );

drop policy if exists "me_attachments_delete_own" on storage.objects;
create policy "me_attachments_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_authorized_user())
  );
