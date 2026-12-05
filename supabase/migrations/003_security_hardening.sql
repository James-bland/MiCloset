-- ============================================================================
-- MiCloset — Endurecimiento de Seguridad (Modo Privado · Correo + Contraseña)
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- ============================================================================

-- 1. Eliminar función pública que listaba nombres de perfiles sin autenticación
drop function if exists public.list_public_profiles();

-- 2. Revocar cualquier permiso del rol anónimo (anon) sobre tablas y secuencias
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- 3. Asegurar que solo usuarios autenticados puedan usar sus propias filas (RLS activo)
grant usage on schema public to authenticated;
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

-- 4. Verificar que RLS está forzado en las 8 tablas
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.garments enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_garments enable row level security;
alter table public.usage_records enable row level security;
alter table public.laundry_records enable row level security;
alter table public.favorites enable row level security;
