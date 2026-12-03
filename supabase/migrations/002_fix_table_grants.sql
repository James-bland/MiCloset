-- ============================================================================
-- MiCloset — Permisos GRANT para el rol authenticated (respetando RLS)
-- + Limpieza de usuarios huérfanos de auth.users sin fila en public.profiles
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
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

-- Limpiar intentos previos que quedaron en auth.users sin perfil asociado
delete from auth.users u
where not exists (
  select 1 from public.profiles p where p.user_id = u.id
);
