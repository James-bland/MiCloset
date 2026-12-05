-- ============================================================================
-- MiHub · Sincronización en la nube (Configuración del Panel + Mini Misiones)
-- Ejecutar en Supabase -> SQL Editor
-- ============================================================================

-- 1. Configuración sincronizada de MiHub (calendarios, Apple Music, CozyLife,
--    cámara, ciudad del clima, orden de widgets, eventos rápidos)
create table if not exists public.hub_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  local_events jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Mini Misiones diarias (Cuarto · Gym · Redes · General) sincronizadas entre
--    computadora, iPhone y iPad
create table if not exists public.hub_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 120),
  category text not null default 'cuarto' check (category in ('cuarto', 'gym', 'redes', 'general')),
  duration_min integer not null default 15 check (duration_min >= 5 and duration_min <= 180),
  is_focus boolean not null default false,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_hub_missions_user_created
  on public.hub_missions (user_id, completed asc, is_focus desc, created_at desc);

-- 3. Seguridad RLS estricta por usuario
alter table public.hub_settings enable row level security;
alter table public.hub_missions enable row level security;

drop policy if exists "hub_settings_owner_all" on public.hub_settings;
create policy "hub_settings_owner_all"
  on public.hub_settings
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "hub_missions_owner_all" on public.hub_missions;
create policy "hub_missions_owner_all"
  on public.hub_missions
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Permisos explícitos
revoke all on public.hub_settings from anon, public;
revoke all on public.hub_missions from anon, public;

grant select, insert, update, delete on public.hub_settings to authenticated;
grant select, insert, update, delete on public.hub_missions to authenticated;

grant all on public.hub_settings to service_role;
grant all on public.hub_missions to service_role;
