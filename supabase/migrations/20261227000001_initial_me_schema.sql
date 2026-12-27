-- ============================================================================
-- ME — Personal Operating System
-- Initial PostgreSQL Schema, Indexes, Triggers, RLS Policies & Storage Bucket
-- Designed following Supabase & PostgreSQL security and performance practices.
-- ============================================================================

-- Extensions
create extension if not exists pgcrypto with schema extensions;

-- Private schema for internal trigger helpers (not exposed via Data API)
create schema if not exists private;

-- ============================================================================
-- 1. UTILITY TRIGGER FUNCTIONS
-- ============================================================================

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- 2.1 User Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  preferred_currency text not null default 'EUR' check (preferred_currency in ('EUR', 'USD', 'GBP')),
  theme_preference text not null default 'system' check (theme_preference in ('system', 'light', 'dark')),
  dashboard_config jsonb not null default '{
    "modules": [
      {"id": "priorities", "visible": true, "order": 0},
      {"id": "finance", "visible": true, "order": 1},
      {"id": "tasks", "visible": true, "order": 2},
      {"id": "projects", "visible": true, "order": 3},
      {"id": "subscriptions", "visible": true, "order": 4},
      {"id": "goals", "visible": true, "order": 5},
      {"id": "ideas", "visible": true, "order": 6},
      {"id": "activity", "visible": true, "order": 7}
    ]
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.2 Custom Categories (shared across modules by scope)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  scope text not null check (scope in ('idea', 'project', 'task', 'goal', 'income', 'expense', 'subscription')),
  color text not null default '#007AFF',
  icon text not null default 'tag',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, scope, name)
);

-- 2.3 Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 140),
  description text not null default '',
  cover_style text not null default 'ocean' check (cover_style in ('ocean', 'graphite', 'sage', 'sand', 'dusk', 'frost')),
  cover_image_url text,
  status text not null default 'activo' check (status in ('activo', 'pausado', 'completado', 'archivado')),
  start_date date,
  target_date date,
  notes text not null default '',
  source_idea_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (target_date is null or start_date is null or target_date >= start_date)
);

-- 2.4 Ideas
create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null default '',
  category text not null default 'General',
  tags text[] not null default '{}',
  priority text not null default 'media' check (priority in ('baja', 'media', 'alta', 'urgente')),
  idea_date date not null default current_date,
  status text not null default 'nueva' check (status in ('nueva', 'explorando', 'en_desarrollo', 'convertida', 'completada', 'descartada')),
  is_archived boolean not null default false,
  converted_project_id uuid references public.projects (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add FK from projects.source_idea_id -> ideas.id idempotently
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'projects_source_idea_id_fkey'
      and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects
      add constraint projects_source_idea_id_fkey
      foreign key (source_idea_id) references public.ideas (id) on delete set null;
  end if;
end $$;

-- 2.5 Goals (Medium & Long-Term Objectives)
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null default '',
  category text not null default 'Personal',
  target_date date,
  status text not null default 'activo' check (status in ('activo', 'pausado', 'completado', 'archivado')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.6 Goal <-> Project Associations (Many-to-Many)
create table if not exists public.goal_projects (
  goal_id uuid not null references public.goals (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (goal_id, project_id)
);

-- 2.7 Milestones (Shared by Projects and Goals)
create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text not null default '',
  due_date date,
  is_completed boolean not null default false,
  completed_at timestamptz,
  project_id uuid references public.projects (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (project_id is not null or goal_id is not null)
);

-- 2.8 Tasks (Daily Organization)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '',
  due_date date,
  priority text not null default 'media' check (priority in ('baja', 'media', 'alta', 'urgente')),
  category text not null default 'Personal',
  project_id uuid references public.projects (id) on delete set null,
  goal_id uuid references public.goals (id) on delete set null,
  is_completed boolean not null default false,
  completed_at timestamptz,
  recurrence text not null default 'ninguna' check (recurrence in ('ninguna', 'diaria', 'semanal', 'mensual', 'anual')),
  is_today_priority boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.9 Financial Transactions (Income & Expenses)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'EUR' check (currency in ('EUR', 'USD', 'GBP')),
  description text not null check (char_length(trim(description)) between 1 and 200),
  category text not null default 'General',
  transaction_date date not null default current_date,
  periodicity text not null default 'unico' check (periodicity in ('unico', 'semanal', 'quincenal', 'mensual', 'trimestral', 'anual')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.10 Subscriptions
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 140),
  description text not null default '',
  price numeric(12, 2) not null check (price > 0),
  currency text not null default 'EUR' check (currency in ('EUR', 'USD', 'GBP')),
  billing_frequency text not null default 'mensual' check (billing_frequency in ('semanal', 'mensual', 'trimestral', 'anual', 'personalizada')),
  custom_interval_value integer check (custom_interval_value is null or custom_interval_value > 0),
  custom_interval_unit text check (custom_interval_unit is null or custom_interval_unit in ('dias', 'semanas', 'meses', 'anos')),
  next_renewal_date date not null,
  category text not null default 'Software',
  status text not null default 'activa' check (status in ('activa', 'pausada', 'cancelada')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    billing_frequency <> 'personalizada'
    or (custom_interval_value is not null and custom_interval_unit is not null)
  )
);

-- 2.11 Activity Entries (Chronological Personal History)
create table if not exists public.activity_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_type text not null default 'nota_diaria' check (
    entry_type in (
      'nota_diaria',
      'reflexion',
      'logro',
      'tarea_completada',
      'hito_proyecto',
      'decision',
      'aprendizaje',
      'experimento'
    )
  ),
  title text not null check (char_length(trim(title)) between 1 and 200),
  content text not null default '',
  entry_date date not null default current_date,
  tags text[] not null default '{}',
  project_id uuid references public.projects (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  goal_id uuid references public.goals (id) on delete set null,
  idea_id uuid references public.ideas (id) on delete set null,
  attachment_path text,
  attachment_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.12 AI Assistant Conversations & Messages
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Conversación con ME',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  pending_action jsonb,
  action_status text check (action_status is null or action_status in ('pending', 'confirmed', 'cancelled', 'failed')),
  model text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. INDEXES (All RLS user_id columns + All Foreign Keys + Common Filters)
-- ============================================================================

create index if not exists categories_user_id_scope_idx on public.categories (user_id, scope);

create index if not exists projects_user_id_status_idx on public.projects (user_id, status);
create index if not exists projects_source_idea_id_idx on public.projects (source_idea_id);

create index if not exists ideas_user_id_status_idx on public.ideas (user_id, status, is_archived);
create index if not exists ideas_converted_project_id_idx on public.ideas (converted_project_id);

create index if not exists goals_user_id_status_idx on public.goals (user_id, status);

create index if not exists goal_projects_user_id_idx on public.goal_projects (user_id);
create index if not exists goal_projects_project_id_idx on public.goal_projects (project_id);

create index if not exists milestones_user_id_idx on public.milestones (user_id);
create index if not exists milestones_project_id_idx on public.milestones (project_id);
create index if not exists milestones_goal_id_idx on public.milestones (goal_id);

create index if not exists tasks_user_id_due_idx on public.tasks (user_id, is_completed, due_date);
create index if not exists tasks_project_id_idx on public.tasks (project_id);
create index if not exists tasks_goal_id_idx on public.tasks (goal_id);

create index if not exists transactions_user_id_date_idx on public.transactions (user_id, transaction_date desc);
create index if not exists transactions_user_id_type_idx on public.transactions (user_id, type);

create index if not exists subscriptions_user_id_status_idx on public.subscriptions (user_id, status, next_renewal_date);

create index if not exists activity_entries_user_id_date_idx on public.activity_entries (user_id, entry_date desc);
create index if not exists activity_entries_project_id_idx on public.activity_entries (project_id);
create index if not exists activity_entries_task_id_idx on public.activity_entries (task_id);
create index if not exists activity_entries_goal_id_idx on public.activity_entries (goal_id);
create index if not exists activity_entries_idea_id_idx on public.activity_entries (idea_id);

create index if not exists ai_conversations_user_id_idx on public.ai_conversations (user_id, updated_at desc);
create index if not exists ai_messages_conversation_id_idx on public.ai_messages (conversation_id, created_at asc);
create index if not exists ai_messages_user_id_idx on public.ai_messages (user_id);

-- ============================================================================
-- 4. UPDATED_AT TRIGGERS & AUTO PROFILE CREATION
-- ============================================================================

do $$
declare
  tbl text;
begin
  for tbl in
    select unnest(array[
      'profiles', 'categories', 'projects', 'ideas', 'goals',
      'milestones', 'tasks', 'transactions', 'subscriptions',
      'activity_entries', 'ai_conversations'
    ])
  loop
    execute format('drop trigger if exists set_updated_at_%I on public.%I;', tbl, tbl);
    execute format(
      'create trigger set_updated_at_%I before update on public.%I for each row execute function private.set_updated_at();',
      tbl, tbl
    );
  end loop;
end $$;

-- Automatically create a profile row on auth.users signup (non-exposed schema)
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ============================================================================
-- 5. ROW LEVEL SECURITY (STRICT PER-USER ISOLATION)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.projects enable row level security;
alter table public.ideas enable row level security;
alter table public.goals enable row level security;
alter table public.goal_projects enable row level security;
alter table public.milestones enable row level security;
alter table public.tasks enable row level security;
alter table public.transactions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.activity_entries enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

-- Profiles (keyed by id = auth.uid())
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

-- Standard user_id owned tables: explicit SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE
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
      'create policy "%s_select_own" on public.%I for select to authenticated using ((select auth.uid()) = user_id);',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_insert_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%s_insert_own" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id);',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_update_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%s_update_own" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);',
      tbl, tbl
    );

    execute format('drop policy if exists "%s_delete_own" on public.%I;', tbl, tbl);
    execute format(
      'create policy "%s_delete_own" on public.%I for delete to authenticated using ((select auth.uid()) = user_id);',
      tbl, tbl
    );
  end loop;
end $$;

-- Explicit Data API privileges: authenticated only, never anon
grant usage on schema public to authenticated;
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ============================================================================
-- 6. PRIVATE STORAGE BUCKET FOR ATTACHMENTS & COVER IMAGES
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'me-attachments',
  'me-attachments',
  false,
  5242880, -- 5 MB limit per file
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do nothing;

-- Storage RLS: users can only read/write/update/delete inside their own <user_id>/ folder
drop policy if exists "me_attachments_select_own" on storage.objects;
create policy "me_attachments_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "me_attachments_insert_own" on storage.objects;
create policy "me_attachments_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "me_attachments_update_own" on storage.objects;
create policy "me_attachments_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "me_attachments_delete_own" on storage.objects;
create policy "me_attachments_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'me-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
