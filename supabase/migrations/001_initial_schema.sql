-- ============================================================================
-- MiCloset (Digital Closet V1.0) — Migración Inicial
-- 8 tablas + Relaciones + RLS estricto + Seed de categorías + Storage privado
-- Ejecutar completo en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- ============================================================================

create extension if not exists pgcrypto;

-- Función utilitaria para mantener updated_at automáticamente
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. TABLA: profiles
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique,
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  avatar_color text not null default '#1D1D1F',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 2. TABLA: categories
-- ============================================================================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  group_key text not null check (group_key in ('top', 'bottom', 'footwear', 'accessory', 'custom')),
  name text not null check (char_length(trim(name)) between 1 and 50),
  subcategories text[] not null default '{}',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists idx_categories_user_id on public.categories(user_id);

-- ============================================================================
-- 3. TABLA: garments
-- ============================================================================
create table if not exists public.garments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category_id uuid references public.categories(id) on delete set null,
  category_group text not null check (category_group in ('top', 'bottom', 'footwear', 'accessory', 'custom')),
  category_name text not null,
  subcategory text not null,
  color text not null,
  brand text,
  description text,
  image_path text not null,
  cleanliness_status text not null default 'clean' check (cleanliness_status in ('clean', 'dirty', 'laundry')),
  usage_count integer not null default 0 check (usage_count >= 0),
  last_used_at timestamptz,
  wash_count integer not null default 0 check (wash_count >= 0),
  last_washed_at timestamptz,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_garments_user_id on public.garments(user_id);
create index if not exists idx_garments_user_cleanliness on public.garments(user_id, cleanliness_status);
create index if not exists idx_garments_user_group on public.garments(user_id, category_group);

create trigger trg_garments_updated_at
  before update on public.garments
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. TABLA: outfits
-- ============================================================================
create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category text not null check (
    category in (
      'formal',
      'semiformal',
      'casual',
      'universidad',
      'deportivo',
      'elegante',
      'fiesta',
      'viaje',
      'otros'
    )
  ),
  description text,
  image_path text,
  usage_count integer not null default 0 check (usage_count >= 0),
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_outfits_user_id on public.outfits(user_id);

create trigger trg_outfits_updated_at
  before update on public.outfits
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. TABLA: outfit_garments (preserva snapshot si una prenda es eliminada)
-- ============================================================================
create table if not exists public.outfit_garments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  garment_id uuid references public.garments(id) on delete set null,
  garment_snapshot jsonb not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_outfit_garments_user_id on public.outfit_garments(user_id);
create index if not exists idx_outfit_garments_outfit_id on public.outfit_garments(outfit_id);
create index if not exists idx_outfit_garments_garment_id on public.outfit_garments(garment_id);

-- ============================================================================
-- 6. TABLA: usage_records (historial cronológico persistente)
-- ============================================================================
create table if not exists public.usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  outfit_name_snapshot text not null,
  garment_ids uuid[] not null default '{}',
  garments_snapshot jsonb not null default '[]'::jsonb,
  used_at timestamptz not null default now(),
  marked_dirty boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_records_user_used_at
  on public.usage_records(user_id, used_at desc);

-- ============================================================================
-- 7. TABLA: laundry_records (historial de cambios de limpieza y lavados)
-- ============================================================================
create table if not exists public.laundry_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  garment_id uuid references public.garments(id) on delete set null,
  garment_name_snapshot text not null,
  previous_status text not null check (previous_status in ('clean', 'dirty', 'laundry')),
  new_status text not null check (new_status in ('clean', 'dirty', 'laundry')),
  washed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_laundry_records_user_washed_at
  on public.laundry_records(user_id, washed_at desc);

-- ============================================================================
-- 8. TABLA: favorites
-- ============================================================================
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, outfit_id)
);

create index if not exists idx_favorites_user_id on public.favorites(user_id);

-- ============================================================================
-- TRIGGER: Sembrar categorías iniciales independientes al crear un perfil
-- ============================================================================
create or replace function public.seed_default_categories_for_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.categories (user_id, group_key, name, subcategories, is_default)
  values
    (
      new.user_id,
      'top',
      'Parte superior',
      array['Camisas', 'Polos', 'Playeras', 'Hoodies', 'Sudaderas', 'Suéteres', 'Chamarras'],
      true
    ),
    (
      new.user_id,
      'bottom',
      'Parte inferior',
      array['Pantalones de mezclilla', 'Pantalones casuales', 'Pantalones formales', 'Pants deportivos', 'Shorts', 'Bermudas'],
      true
    ),
    (
      new.user_id,
      'footwear',
      'Calzado',
      array['Tenis', 'Zapatos formales', 'Botas', 'Sandalias'],
      true
    ),
    (
      new.user_id,
      'accessory',
      'Accesorios',
      array['Relojes', 'Cinturones', 'Gorras', 'Otros'],
      true
    )
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_seed_default_categories on public.profiles;
create trigger trg_seed_default_categories
  after insert on public.profiles
  for each row execute function public.seed_default_categories_for_profile();

-- ============================================================================
-- FUNCIÓN PÚBLICA SEGURA PARA SELECTOR DE PERFILES (sin exponer datos privados)
-- Devuelve únicamente slug, nombre visible y color de avatar.
-- ============================================================================
create or replace function public.list_public_profiles()
returns table (
  slug text,
  display_name text,
  avatar_color text
)
language sql
security definer
set search_path = public
as $$
  select p.slug, p.display_name, p.avatar_color
  from public.profiles p
  order by p.created_at asc;
$$;

grant execute on function public.list_public_profiles() to anon, authenticated;

-- ============================================================================
-- PERMISOS GRANT AL ROL AUTHENTICATED (protegido siempre por RLS)
-- ============================================================================
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.categories,
  public.garments,
  public.outfits,
  public.outfit_garments,
  public.usage_records,
  public.laundry_records,
  public.favorites
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- ============================================================================
-- POLÍTICAS ROW LEVEL SECURITY (RLS) EN LAS 8 TABLAS
-- Cada usuario solo puede leer, crear, actualizar y eliminar SUS propios datos
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.garments enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_garments enable row level security;
alter table public.usage_records enable row level security;
alter table public.laundry_records enable row level security;
alter table public.favorites enable row level security;

-- profiles
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = user_id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = user_id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using (auth.uid() = user_id);

-- categories
create policy "categories_select_own" on public.categories
  for select to authenticated using (auth.uid() = user_id);
create policy "categories_insert_own" on public.categories
  for insert to authenticated with check (auth.uid() = user_id);
create policy "categories_update_own" on public.categories
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "categories_delete_own" on public.categories
  for delete to authenticated using (auth.uid() = user_id);

-- garments
create policy "garments_select_own" on public.garments
  for select to authenticated using (auth.uid() = user_id);
create policy "garments_insert_own" on public.garments
  for insert to authenticated with check (auth.uid() = user_id);
create policy "garments_update_own" on public.garments
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "garments_delete_own" on public.garments
  for delete to authenticated using (auth.uid() = user_id);

-- outfits
create policy "outfits_select_own" on public.outfits
  for select to authenticated using (auth.uid() = user_id);
create policy "outfits_insert_own" on public.outfits
  for insert to authenticated with check (auth.uid() = user_id);
create policy "outfits_update_own" on public.outfits
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "outfits_delete_own" on public.outfits
  for delete to authenticated using (auth.uid() = user_id);

-- outfit_garments
create policy "outfit_garments_select_own" on public.outfit_garments
  for select to authenticated using (auth.uid() = user_id);
create policy "outfit_garments_insert_own" on public.outfit_garments
  for insert to authenticated with check (auth.uid() = user_id);
create policy "outfit_garments_update_own" on public.outfit_garments
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "outfit_garments_delete_own" on public.outfit_garments
  for delete to authenticated using (auth.uid() = user_id);

-- usage_records
create policy "usage_records_select_own" on public.usage_records
  for select to authenticated using (auth.uid() = user_id);
create policy "usage_records_insert_own" on public.usage_records
  for insert to authenticated with check (auth.uid() = user_id);
create policy "usage_records_update_own" on public.usage_records
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "usage_records_delete_own" on public.usage_records
  for delete to authenticated using (auth.uid() = user_id);

-- laundry_records
create policy "laundry_records_select_own" on public.laundry_records
  for select to authenticated using (auth.uid() = user_id);
create policy "laundry_records_insert_own" on public.laundry_records
  for insert to authenticated with check (auth.uid() = user_id);
create policy "laundry_records_update_own" on public.laundry_records
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "laundry_records_delete_own" on public.laundry_records
  for delete to authenticated using (auth.uid() = user_id);

-- favorites
create policy "favorites_select_own" on public.favorites
  for select to authenticated using (auth.uid() = user_id);
create policy "favorites_insert_own" on public.favorites
  for insert to authenticated with check (auth.uid() = user_id);
create policy "favorites_update_own" on public.favorites
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "favorites_delete_own" on public.favorites
  for delete to authenticated using (auth.uid() = user_id);

-- ============================================================================
-- SUPABASE STORAGE: Bucket privado 'garment-photos' con aislamiento por usuario
-- Cada archivo se guarda en: <auth.uid()>/<uuid>.webp
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'garment-photos',
  'garment-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "garment_photos_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'garment-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "garment_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'garment-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "garment_photos_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'garment-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'garment-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "garment_photos_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'garment-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
