-- ============================================================================
-- MiHub · Módulo MiGym (Actividad diaria & sincronización con Apple Fitness)
-- Ejecutar en Supabase -> SQL Editor
-- ============================================================================

-- 1. Metas diarias y token privado para sincronización desde Atajos de Apple
create table if not exists public.fitness_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  move_goal integer not null default 500 check (move_goal > 0 and move_goal <= 10000),
  exercise_goal integer not null default 30 check (exercise_goal > 0 and exercise_goal <= 1440),
  stand_goal integer not null default 12 check (stand_goal > 0 and stand_goal <= 24),
  steps_goal integer not null default 8000 check (steps_goal > 0 and steps_goal <= 100000),
  sync_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  updated_at timestamptz not null default now()
);

-- 2. Registro diario de anillos de actividad (uno por día y usuario)
create table if not exists public.fitness_daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  move_kcal integer not null default 0 check (move_kcal >= 0),
  exercise_min integer not null default 0 check (exercise_min >= 0),
  stand_hours integer not null default 0 check (stand_hours >= 0 and stand_hours <= 24),
  steps integer not null default 0 check (steps >= 0),
  workout_notes text,
  source text not null default 'manual' check (source in ('apple_shortcut', 'manual', 'webhook')),
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index if not exists idx_fitness_daily_logs_user_date
  on public.fitness_daily_logs (user_id, log_date desc);

-- 3. Seguridad RLS estricta por usuario
alter table public.fitness_settings enable row level security;
alter table public.fitness_daily_logs enable row level security;

drop policy if exists "fitness_settings_owner_all" on public.fitness_settings;
create policy "fitness_settings_owner_all"
  on public.fitness_settings
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "fitness_daily_logs_owner_all" on public.fitness_daily_logs;
create policy "fitness_daily_logs_owner_all"
  on public.fitness_daily_logs
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Permisos explícitos (bloqueado para anon, permitido para authenticated y service_role)
revoke all on public.fitness_settings from anon, public;
revoke all on public.fitness_daily_logs from anon, public;

grant select, insert, update, delete on public.fitness_settings to authenticated;
grant select, insert, update, delete on public.fitness_daily_logs to authenticated;

grant all on public.fitness_settings to service_role;
grant all on public.fitness_daily_logs to service_role;
