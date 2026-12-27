-- ============================================================================
-- ME — Zero-Trust Hardening: Restrict all SECURITY DEFINER gate/rate-limit RPCs
-- exclusively to service_role (invoked only from hardened Edge Functions) and
-- add privacy-preserving per-client-hash brute-force protection.
-- ============================================================================

-- Replace verify_me_access_key with service_role-only version accepting hashed client scope
drop function if exists public.verify_me_access_key(text);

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
  v_recent_fails integer;
  v_matched boolean := false;
  v_max_fails constant integer := 6;
begin
  delete from private.access_attempts
  where created_at < now() - interval '24 hours';

  select count(*)
    into v_recent_fails
  from private.access_attempts
  where attempt_scope = v_scope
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
  values (v_scope, v_matched);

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

revoke all on function public.me_internal_verify_gate(text, text) from public, anon, authenticated;
grant execute on function public.me_internal_verify_gate(text, text) to service_role;

-- Replace authorize_me_account with service_role-only version
drop function if exists public.authorize_me_account(text);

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
  v_recent_fails integer;
  v_matched boolean := false;
  v_max_fails constant integer := 6;
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'authorized', false, 'error', 'unauthenticated');
  end if;

  delete from private.access_attempts
  where created_at < now() - interval '24 hours';

  select count(*)
    into v_recent_fails
  from private.access_attempts
  where attempt_scope in (v_ip_scope, v_user_scope)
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
  values (v_user_scope, v_matched);

  if not v_matched then
    insert into private.access_attempts (attempt_scope, succeeded)
    values (v_ip_scope, false);
    return jsonb_build_object(
      'ok', false,
      'authorized', false,
      'locked', (v_recent_fails + 1) >= v_max_fails,
      'remaining', greatest(0, v_max_fails - (v_recent_fails + 1))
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

-- Replace consume_ai_rate_limit with service_role-only version
drop function if exists public.consume_ai_rate_limit();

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
