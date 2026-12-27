-- ============================================================================
-- ME — Security Audit Remediation Migration (Zero-Trust & Concurrency Hardening)
-- Addresses CRIT-01, HIGH-02, MED-03, MED-04, MED-06, LOW-01, LOW-03
-- ============================================================================

-- 1. Standalone created_at indexes for fast pruning on private security tables
create index if not exists access_attempts_created_at_idx
  on private.access_attempts (created_at);

create index if not exists ai_rate_limits_created_at_idx
  on private.ai_rate_limits (created_at);

-- 2. Defense-in-depth on private schema: enable RLS (zero policies) + default privileges
alter table private.app_access_gate enable row level security;
alter table private.access_attempts enable row level security;
alter table private.ai_rate_limits enable row level security;

revoke execute on function private.set_updated_at() from public, anon, authenticated;

alter default privileges in schema private
  revoke all on tables from public, anon, authenticated;
alter default privileges in schema private
  revoke all on functions from public, anon, authenticated;

-- 3. Tighten public.profiles privileges (column-level UPDATE, no direct INSERT/DELETE)
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_delete_own" on public.profiles;

revoke insert, delete, update on public.profiles from authenticated;
grant update (display_name, preferred_currency, theme_preference, dashboard_config)
  on public.profiles to authenticated;

-- 4. Validate cover_image_url strictly as HTTPS (prevent CSS injection)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'projects_cover_image_url_https_check'
      and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects
      add constraint projects_cover_image_url_https_check
      check (
        cover_image_url is null
        or (
          char_length(cover_image_url) <= 2048
          and cover_image_url ~ '^https://[^[:space:]"''()<>]+$'
        )
      );
  end if;
end $$;

-- 5. Enforce idempotent Storage bucket security limits
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'me-attachments',
  'me-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 6. Atomic, advisory-locked, global-circuit-breaker gate verification RPC
create or replace function public.me_internal_verify_gate(
  p_key text,
  p_client_scope text default 'default'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_scope text := 'ip:' || coalesce(nullif(trim(p_client_scope), ''), 'default');
  v_ip_fails integer;
  v_global_fails integer;
  v_matched boolean := false;
  v_max_ip_fails constant integer := 5;
  v_max_global_fails constant integer := 20;
begin
  -- Serialize gate checks to prevent concurrent TOCTOU brute-force bursts
  perform pg_advisory_xact_lock(hashtext('me_gate_global'));
  perform pg_advisory_xact_lock(hashtext('me_gate:' || v_scope));

  delete from private.access_attempts
  where created_at < now() - interval '24 hours';

  select count(*)
    into v_ip_fails
  from private.access_attempts
  where attempt_scope = v_scope
    and succeeded = false
    and created_at > now() - interval '15 minutes';

  select count(*)
    into v_global_fails
  from private.access_attempts
  where attempt_scope like 'ip:%'
    and succeeded = false
    and created_at > now() - interval '15 minutes';

  if v_ip_fails >= v_max_ip_fails or v_global_fails >= v_max_global_fails then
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

  -- Enforce bcrypt 72-byte limit strictly
  if p_key is not null
     and char_length(trim(p_key)) >= 4
     and octet_length(trim(p_key)) <= 72 then
    v_matched := (extensions.crypt(trim(p_key), v_hash) = v_hash);
  end if;

  insert into private.access_attempts (attempt_scope, succeeded)
  values (v_scope, v_matched);

  if v_matched then
    return jsonb_build_object('ok', true, 'locked', false);
  end if;

  return jsonb_build_object(
    'ok', false,
    'locked', (v_ip_fails + 1) >= v_max_ip_fails or (v_global_fails + 1) >= v_max_global_fails
  );
end;
$$;

revoke all on function public.me_internal_verify_gate(text, text) from public, anon, authenticated;
grant execute on function public.me_internal_verify_gate(text, text) to service_role;

-- 7. Atomic, advisory-locked account authorization RPC (fixes double-count & race condition)
create or replace function public.me_internal_authorize_user(
  p_user_id uuid,
  p_key text,
  p_client_scope text default 'default'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_ip_scope text := 'ip:' || coalesce(nullif(trim(p_client_scope), ''), 'default');
  v_user_scope text := 'user:' || p_user_id::text;
  v_ip_fails integer;
  v_user_fails integer;
  v_global_fails integer;
  v_matched boolean := false;
  v_max_fails constant integer := 5;
  v_max_global_fails constant integer := 20;
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'authorized', false, 'error', 'unauthenticated');
  end if;

  perform pg_advisory_xact_lock(hashtext('me_gate_global'));
  perform pg_advisory_xact_lock(hashtext('me_gate:' || v_user_scope));

  delete from private.access_attempts
  where created_at < now() - interval '24 hours';

  select count(*) into v_ip_fails
  from private.access_attempts
  where attempt_scope = v_ip_scope
    and succeeded = false
    and created_at > now() - interval '15 minutes';

  select count(*) into v_user_fails
  from private.access_attempts
  where attempt_scope = v_user_scope
    and succeeded = false
    and created_at > now() - interval '15 minutes';

  select count(*) into v_global_fails
  from private.access_attempts
  where attempt_scope like 'ip:%'
    and succeeded = false
    and created_at > now() - interval '15 minutes';

  if greatest(v_ip_fails, v_user_fails) >= v_max_fails
     or v_global_fails >= v_max_global_fails then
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

  if p_key is not null
     and char_length(trim(p_key)) >= 4
     and octet_length(trim(p_key)) <= 72 then
    v_matched := (extensions.crypt(trim(p_key), v_hash) = v_hash);
  end if;

  insert into private.access_attempts (attempt_scope, succeeded)
  values (v_user_scope, v_matched);

  if not v_matched then
    insert into private.access_attempts (attempt_scope, succeeded)
    values (v_ip_scope, false);
    return jsonb_build_object(
      'ok', false,
      'authorized', false,
      'locked', (greatest(v_ip_fails, v_user_fails) + 1) >= v_max_fails
        or (v_global_fails + 1) >= v_max_global_fails
    );
  end if;

  perform set_config('me.allow_auth_elevation', 'on', true);

  insert into public.profiles (id, is_authorized)
  values (p_user_id, true)
  on conflict (id) do update
    set is_authorized = true,
        updated_at = now();

  return jsonb_build_object('ok', true, 'authorized', true, 'locked', false);
end;
$$;

revoke all on function public.me_internal_authorize_user(uuid, text, text) from public, anon, authenticated;
grant execute on function public.me_internal_authorize_user(uuid, text, text) to service_role;

-- 8. Atomic, advisory-locked Mistral AI rate limiter
create or replace function public.me_internal_consume_ai_rate_limit(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_auth boolean;
  v_count integer;
begin
  if p_user_id is null then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtext('me_ai_rl:' || p_user_id::text));

  select is_authorized into v_is_auth from public.profiles where id = p_user_id;
  if coalesce(v_is_auth, false) <> true then
    return false;
  end if;

  delete from private.ai_rate_limits
  where created_at < now() - interval '1 hour';

  select count(*)
    into v_count
  from private.ai_rate_limits
  where user_id = p_user_id
    and created_at > now() - interval '10 minutes';

  if v_count >= 25 then
    return false;
  end if;

  insert into private.ai_rate_limits (user_id) values (p_user_id);
  return true;
end;
$$;

revoke all on function public.me_internal_consume_ai_rate_limit(uuid) from public, anon, authenticated;
grant execute on function public.me_internal_consume_ai_rate_limit(uuid) to service_role;
