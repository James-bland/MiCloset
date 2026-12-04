import { supabase } from '../lib/supabase';
import {
  createSignedPhotoUrls,
  deleteGarmentPhoto,
  uploadGarmentPhoto,
} from './storageService';
import type {
  Garment,
  Outfit,
  OutfitCategory,
  OutfitGarment,
  OutfitItemView,
  UsageRecord,
} from '../types/domain';

export interface OutfitFormPayload {
  name: string;
  category: OutfitCategory;
  description: string;
  selectedGarments: Garment[];
  photoFile?: File | null;
  removeCustomPhoto?: boolean;
}

function buildSnapshot(garment: Garment): OutfitGarment['garment_snapshot'] {
  return {
    name: garment.name,
    category_name: garment.category_name,
    subcategory: garment.subcategory,
    color: garment.color,
    image_path: garment.image_path,
  };
}

export async function fetchUserOutfits(
  userId: string,
  knownGarments?: Garment[]
): Promise<Outfit[]> {
  if (!supabase) return [];

  const [outfitsRes, linksRes, favsRes, garmentsRes] = await Promise.all([
    supabase
      .from('outfits')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('outfit_garments')
      .select('*')
      .eq('user_id', userId)
      .order('position', { ascending: true }),
    supabase
      .from('favorites')
      .select('outfit_id')
      .eq('user_id', userId),
    knownGarments
      ? Promise.resolve({ data: knownGarments, error: null })
      : supabase
          .from('garments')
          .select('*')
          .eq('user_id', userId)
          .eq('is_archived', false),
  ]);

  if (outfitsRes.error) {
    throw new Error(`No se pudieron cargar los outfits: ${outfitsRes.error.message}`);
  }

  const rawOutfits = (outfitsRes.data ?? []) as Outfit[];
  const rawLinks = (linksRes.data ?? []) as OutfitGarment[];
  const favoriteIds = new Set(
    ((favsRes.data ?? []) as Array<{ outfit_id: string }>).map((f) => f.outfit_id)
  );
  const garmentsList = (garmentsRes.data ?? []) as Garment[];
  const garmentById = new Map(garmentsList.map((g) => [g.id, g]));

  // Recolectar todas las rutas de imagen para firmar en una sola petición
  const allPaths: string[] = [];
  for (const outfit of rawOutfits) {
    if (outfit.image_path) allPaths.push(outfit.image_path);
  }
  for (const g of garmentsList) {
    if (g.image_path && !g.image_url) allPaths.push(g.image_path);
  }
  for (const link of rawLinks) {
    if (link.garment_snapshot?.image_path) {
      allPaths.push(link.garment_snapshot.image_path);
    }
  }

  const signedUrls = await createSignedPhotoUrls(allPaths);

  const linksByOutfit = new Map<string, OutfitGarment[]>();
  for (const link of rawLinks) {
    const bucket = linksByOutfit.get(link.outfit_id) ?? [];
    bucket.push(link);
    linksByOutfit.set(link.outfit_id, bucket);
  }

  return rawOutfits.map((outfit) => {
    const outfitLinks = linksByOutfit.get(outfit.id) ?? [];
    const liveGarments: Garment[] = [];
    const items: OutfitItemView[] = outfitLinks.map((link) => {
      const live = link.garment_id ? garmentById.get(link.garment_id) : undefined;
      if (live) {
        const enrichedLive: Garment = {
          ...live,
          image_url: live.image_url || signedUrls[live.image_path] || '',
        };
        liveGarments.push(enrichedLive);
        return {
          link_id: link.id,
          garment_id: live.id,
          is_deleted: false,
          name: live.name,
          category_name: live.category_name,
          subcategory: live.subcategory,
          color: live.color,
          image_path: live.image_path,
          image_url: enrichedLive.image_url,
          cleanliness_status: live.cleanliness_status,
          garment: enrichedLive,
        };
      }

      const snap = link.garment_snapshot;
      return {
        link_id: link.id,
        garment_id: null,
        is_deleted: true,
        name: snap?.name ?? 'Prenda eliminada',
        category_name: snap?.category_name ?? 'Sin categoría',
        subcategory: snap?.subcategory ?? '',
        color: snap?.color ?? 'gris',
        image_path: snap?.image_path ?? '',
        image_url: snap?.image_path ? signedUrls[snap.image_path] : undefined,
      };
    });

    return {
      ...outfit,
      image_url: outfit.image_path ? signedUrls[outfit.image_path] ?? null : null,
      is_favorite: favoriteIds.has(outfit.id),
      garments: liveGarments,
      items,
    };
  });
}

export async function createOutfit(
  userId: string,
  payload: OutfitFormPayload
): Promise<Outfit> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  if (payload.selectedGarments.length === 0) {
    throw new Error('Selecciona al menos una prenda para formar el outfit.');
  }

  let uploadedImagePath: string | null = null;
  if (payload.photoFile) {
    const uploaded = await uploadGarmentPhoto(userId, payload.photoFile);
    uploadedImagePath = uploaded.path;
  }

  const { data: createdOutfit, error: outfitError } = await supabase
    .from('outfits')
    .insert({
      user_id: userId,
      name: payload.name.trim(),
      category: payload.category,
      description: payload.description.trim() || null,
      image_path: uploadedImagePath,
    })
    .select('*')
    .single();

  if (outfitError || !createdOutfit) {
    if (uploadedImagePath) await deleteGarmentPhoto(uploadedImagePath);
    throw new Error(
      `No se pudo crear el outfit: ${outfitError?.message ?? 'Error desconocido'}`
    );
  }

  const linkRows = payload.selectedGarments.map((garment, idx) => ({
    user_id: userId,
    outfit_id: createdOutfit.id,
    garment_id: garment.id,
    garment_snapshot: buildSnapshot(garment),
    position: idx,
  }));

  const { error: linksError } = await supabase
    .from('outfit_garments')
    .insert(linkRows);

  if (linksError) {
    await supabase.from('outfits').delete().eq('id', createdOutfit.id);
    if (uploadedImagePath) await deleteGarmentPhoto(uploadedImagePath);
    throw new Error(
      `No se pudieron vincular las prendas al outfit: ${linksError.message}`
    );
  }

  const outfits = await fetchUserOutfits(userId, payload.selectedGarments);
  const full = outfits.find((o) => o.id === createdOutfit.id);
  if (!full) {
    throw new Error('El outfit se guardó, pero no se pudo recargar.');
  }
  return full;
}

export async function updateOutfit(
  userId: string,
  existing: Outfit,
  payload: OutfitFormPayload
): Promise<Outfit> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  if (payload.selectedGarments.length === 0) {
    throw new Error('Selecciona al menos una prenda para el outfit.');
  }

  let nextImagePath = existing.image_path;
  let uploadedNewPath: string | null = null;

  if (payload.photoFile) {
    const uploaded = await uploadGarmentPhoto(userId, payload.photoFile);
    nextImagePath = uploaded.path;
    uploadedNewPath = uploaded.path;
  } else if (payload.removeCustomPhoto) {
    nextImagePath = null;
  }

  const { error: updateError } = await supabase
    .from('outfits')
    .update({
      name: payload.name.trim(),
      category: payload.category,
      description: payload.description.trim() || null,
      image_path: nextImagePath,
    })
    .eq('id', existing.id);

  if (updateError) {
    if (uploadedNewPath) await deleteGarmentPhoto(uploadedNewPath);
    throw new Error(`No se pudo actualizar el outfit: ${updateError.message}`);
  }

  // Reemplazar relaciones de prendas manteniendo snapshots frescos
  const { error: delLinksError } = await supabase
    .from('outfit_garments')
    .delete()
    .eq('outfit_id', existing.id);

  if (delLinksError) {
    throw new Error(
      `No se pudieron actualizar las prendas del outfit: ${delLinksError.message}`
    );
  }

  const linkRows = payload.selectedGarments.map((garment, idx) => ({
    user_id: userId,
    outfit_id: existing.id,
    garment_id: garment.id,
    garment_snapshot: buildSnapshot(garment),
    position: idx,
  }));

  const { error: insertLinksError } = await supabase
    .from('outfit_garments')
    .insert(linkRows);

  if (insertLinksError) {
    throw new Error(
      `No se pudieron guardar las prendas del outfit: ${insertLinksError.message}`
    );
  }

  // Limpiar foto custom anterior si cambió o fue removida
  if (
    existing.image_path &&
    existing.image_path !== nextImagePath
  ) {
    await deleteGarmentPhoto(existing.image_path);
  }

  const outfits = await fetchUserOutfits(userId);
  const full = outfits.find((o) => o.id === existing.id);
  if (!full) {
    throw new Error('No se pudo recargar el outfit actualizado.');
  }
  return full;
}

export async function duplicateOutfit(
  userId: string,
  source: Outfit,
  allOutfits: Outfit[]
): Promise<Outfit> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  // Generar nombre único para la copia
  const baseName = `${source.name} (copia)`;
  let candidateName = baseName;
  let suffix = 2;
  while (
    allOutfits.some(
      (o) => o.name.trim().toLowerCase() === candidateName.toLowerCase()
    )
  ) {
    candidateName = `${source.name} (copia ${suffix})`;
    suffix += 1;
  }

  const { data: created, error: createError } = await supabase
    .from('outfits')
    .insert({
      user_id: userId,
      name: candidateName,
      category: source.category,
      description: source.description,
      image_path: null, // Usa el collage visual de sus prendas para no compartir el mismo archivo de Storage
    })
    .select('*')
    .single();

  if (createError || !created) {
    throw new Error(
      `No se pudo duplicar el outfit: ${createError?.message ?? 'Error'}`
    );
  }

  const sourceItems = source.items ?? [];
  if (sourceItems.length > 0) {
    const linkRows = sourceItems.map((item, idx) => ({
      user_id: userId,
      outfit_id: created.id,
      garment_id: item.garment_id,
      garment_snapshot: {
        name: item.name,
        category_name: item.category_name,
        subcategory: item.subcategory,
        color: item.color,
        image_path: item.image_path,
      },
      position: idx,
    }));

    const { error: linksError } = await supabase
      .from('outfit_garments')
      .insert(linkRows);

    if (linksError) {
      await supabase.from('outfits').delete().eq('id', created.id);
      throw new Error(`No se pudieron copiar las prendas: ${linksError.message}`);
    }
  }

  const outfits = await fetchUserOutfits(userId);
  const full = outfits.find((o) => o.id === created.id);
  if (!full) {
    throw new Error('No se pudo cargar el outfit duplicado.');
  }
  return full;
}

export async function deleteOutfit(outfit: Outfit): Promise<void> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  const { error } = await supabase
    .from('outfits')
    .delete()
    .eq('id', outfit.id);

  if (error) {
    throw new Error(`No se pudo eliminar el outfit: ${error.message}`);
  }

  // Eliminar foto personalizada del outfit si existía (nunca toca las fotos de prendas)
  if (outfit.image_path) {
    await deleteGarmentPhoto(outfit.image_path);
  }
}

export async function toggleOutfitFavorite(
  userId: string,
  outfitId: string,
  currentlyFavorite: boolean
): Promise<boolean> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  if (currentlyFavorite) {
    const { error } = await supabase
      .from('favorites')
      .delete()
      .eq('user_id', userId)
      .eq('outfit_id', outfitId);

    if (error) {
      throw new Error(`No se pudo quitar de favoritos: ${error.message}`);
    }
    return false;
  }

  const { error } = await supabase
    .from('favorites')
    .insert({ user_id: userId, outfit_id: outfitId });

  if (error && error.code !== '23505') {
    throw new Error(`No se pudo marcar como favorito: ${error.message}`);
  }
  return true;
}

export async function fetchOutfitUsageHistory(
  userId: string,
  outfitId: string
): Promise<UsageRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('usage_records')
    .select('*')
    .eq('user_id', userId)
    .eq('outfit_id', outfitId)
    .order('used_at', { ascending: false })
    .limit(20);

  if (error) {
    throw new Error(`No se pudo cargar el historial del outfit: ${error.message}`);
  }

  return (data ?? []) as UsageRecord[];
}
