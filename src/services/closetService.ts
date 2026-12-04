import { supabase } from '../lib/supabase';
import {
  createSignedPhotoUrls,
  deleteGarmentPhoto,
  uploadGarmentPhoto,
} from './storageService';
import type {
  Category,
  CategoryGroup,
  CleanlinessStatus,
  Garment,
} from '../types/domain';

export interface GarmentFormPayload {
  name: string;
  categoryId: string;
  categoryGroup: CategoryGroup;
  categoryName: string;
  subcategory: string;
  color: string;
  brand: string;
  description: string;
  cleanlinessStatus: CleanlinessStatus;
  photoFile?: File | null;
}

export async function fetchUserCategories(userId: string): Promise<Category[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('categories')
    .select('id, user_id, group_key, name, subcategories, is_default, created_at')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`No se pudieron cargar las categorías: ${error.message}`);
  }

  return (data ?? []) as Category[];
}

export async function createCustomCategory(
  userId: string,
  input: { name: string; groupKey: CategoryGroup; subcategories: string[] }
): Promise<Category> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  const trimmedName = input.name.trim();
  const cleanSubs = Array.from(
    new Set(
      input.subcategories
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    )
  );

  if (trimmedName.length < 2) {
    throw new Error('Escribe un nombre de categoría de al menos 2 caracteres.');
  }

  const finalSubs = cleanSubs.length > 0 ? cleanSubs : ['General'];

  const { data, error } = await supabase
    .from('categories')
    .insert({
      user_id: userId,
      group_key: input.groupKey,
      name: trimmedName,
      subcategories: finalSubs,
      is_default: false,
    })
    .select('id, user_id, group_key, name, subcategories, is_default, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('Ya existe una categoría con ese nombre.');
    }
    throw new Error(`No se pudo crear la categoría: ${error.message}`);
  }

  return data as Category;
}

export async function addSubcategoryToCategory(
  category: Category,
  subcategoryName: string
): Promise<Category> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  const cleaned = subcategoryName.trim();
  if (cleaned.length < 2) {
    throw new Error('Escribe una subcategoría de al menos 2 caracteres.');
  }

  const exists = category.subcategories.some(
    (item) => item.toLowerCase() === cleaned.toLowerCase()
  );
  if (exists) {
    throw new Error('Esa subcategoría ya existe en esta categoría.');
  }

  const nextSubs = [...category.subcategories, cleaned];
  const { data, error } = await supabase
    .from('categories')
    .update({ subcategories: nextSubs })
    .eq('id', category.id)
    .select('id, user_id, group_key, name, subcategories, is_default, created_at')
    .single();

  if (error) {
    throw new Error(`No se pudo agregar la subcategoría: ${error.message}`);
  }

  return data as Category;
}

export async function fetchUserGarments(userId: string): Promise<Garment[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('garments')
    .select('*')
    .eq('user_id', userId)
    .eq('is_archived', false)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`No se pudieron cargar las prendas: ${error.message}`);
  }

  const garments = (data ?? []) as Garment[];
  const paths = garments.map((g) => g.image_path).filter(Boolean);
  const urlMap = await createSignedPhotoUrls(paths);

  return garments.map((garment) => ({
    ...garment,
    image_url: urlMap[garment.image_path] ?? '',
  }));
}

export async function createGarment(
  userId: string,
  input: GarmentFormPayload
): Promise<Garment> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  if (!input.photoFile) {
    throw new Error('Selecciona o toma una fotografía para la prenda.');
  }

  const uploaded = await uploadGarmentPhoto(userId, input.photoFile);

  const { data, error } = await supabase
    .from('garments')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      category_id: input.categoryId || null,
      category_group: input.categoryGroup,
      category_name: input.categoryName,
      subcategory: input.subcategory.trim(),
      color: input.color,
      brand: input.brand.trim() || null,
      description: input.description.trim() || null,
      image_path: uploaded.path,
      cleanliness_status: input.cleanlinessStatus,
    })
    .select('*')
    .single();

  if (error) {
    // Limpiar foto subida si falla la inserción en base de datos
    await deleteGarmentPhoto(uploaded.path);
    throw new Error(`No se pudo registrar la prenda: ${error.message}`);
  }

  const urlMap = await createSignedPhotoUrls([uploaded.path]);
  return {
    ...(data as Garment),
    image_url: urlMap[uploaded.path] ?? '',
  };
}

export async function updateGarment(
  userId: string,
  existing: Garment,
  input: GarmentFormPayload
): Promise<Garment> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  let nextImagePath = existing.image_path;
  let uploadedNewPath: string | null = null;

  if (input.photoFile) {
    const uploaded = await uploadGarmentPhoto(userId, input.photoFile);
    nextImagePath = uploaded.path;
    uploadedNewPath = uploaded.path;
  }

  const isMarkedWashed =
    existing.cleanliness_status !== 'clean' && input.cleanlinessStatus === 'clean';
  const nowIso = new Date().toISOString();

  const updatePayload: Record<string, unknown> = {
    name: input.name.trim(),
    category_id: input.categoryId || null,
    category_group: input.categoryGroup,
    category_name: input.categoryName,
    subcategory: input.subcategory.trim(),
    color: input.color,
    brand: input.brand.trim() || null,
    description: input.description.trim() || null,
    image_path: nextImagePath,
    cleanliness_status: input.cleanlinessStatus,
  };

  if (isMarkedWashed) {
    updatePayload.wash_count = existing.wash_count + 1;
    updatePayload.last_washed_at = nowIso;
  }

  const { data, error } = await supabase
    .from('garments')
    .update(updatePayload)
    .eq('id', existing.id)
    .select('*')
    .single();

  if (error) {
    if (uploadedNewPath) {
      await deleteGarmentPhoto(uploadedNewPath);
    }
    throw new Error(`No se pudo actualizar la prenda: ${error.message}`);
  }

  // Eliminar fotografía anterior si fue reemplazada
  if (uploadedNewPath && existing.image_path && existing.image_path !== uploadedNewPath) {
    await deleteGarmentPhoto(existing.image_path);
  }

  // Conservar historial de limpieza cuando cambió el estado
  if (existing.cleanliness_status !== input.cleanlinessStatus) {
    await supabase.from('laundry_records').insert({
      user_id: userId,
      garment_id: existing.id,
      garment_name_snapshot: input.name.trim(),
      previous_status: existing.cleanliness_status,
      new_status: input.cleanlinessStatus,
      washed_at: nowIso,
    });
  }

  const urlMap = await createSignedPhotoUrls([nextImagePath]);
  return {
    ...(data as Garment),
    image_url: urlMap[nextImagePath] ?? existing.image_url ?? '',
  };
}

export async function updateGarmentCleanliness(
  userId: string,
  garment: Garment,
  nextStatus: CleanlinessStatus
): Promise<Garment> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  if (garment.cleanliness_status === nextStatus) return garment;

  const nowIso = new Date().toISOString();
  const wasWashed = garment.cleanliness_status !== 'clean' && nextStatus === 'clean';

  const patch: Record<string, unknown> = {
    cleanliness_status: nextStatus,
  };
  if (wasWashed) {
    patch.wash_count = garment.wash_count + 1;
    patch.last_washed_at = nowIso;
  }

  const { data, error } = await supabase
    .from('garments')
    .update(patch)
    .eq('id', garment.id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`No se pudo actualizar el estado de limpieza: ${error.message}`);
  }

  await supabase.from('laundry_records').insert({
    user_id: userId,
    garment_id: garment.id,
    garment_name_snapshot: garment.name,
    previous_status: garment.cleanliness_status,
    new_status: nextStatus,
    washed_at: nowIso,
  });

  return {
    ...(data as Garment),
    image_url: garment.image_url,
  };
}

export async function deleteGarment(garment: Garment): Promise<void> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  const { error } = await supabase
    .from('garments')
    .delete()
    .eq('id', garment.id);

  if (error) {
    throw new Error(`No se pudo eliminar la prenda: ${error.message}`);
  }

  // Nota: outfit_garments y usage_records conservan los snapshots históricos intactos.
  if (garment.image_path) {
    await deleteGarmentPhoto(garment.image_path);
  }
}
