import { supabase } from '../lib/supabase';
import { createSignedPhotoUrls } from './storageService';
import { updateGarmentCleanliness } from './closetService';
import type {
  CleanlinessStatus,
  Garment,
  LaundryRecord,
  Outfit,
  UsageRecord,
} from '../types/domain';

export interface EnrichedUsageRecord extends UsageRecord {
  signed_thumbnails?: Record<string, string>;
}

/**
 * Recalcula de forma exacta usage_count y last_used_at desde usage_records
 * para los outfits y prendas afectados, evitando desincronizaciones al crear,
 * corregir o eliminar registros.
 */
async function recalculateUsageStats(
  userId: string,
  affectedOutfitIds: string[],
  affectedGarmentIds: string[]
): Promise<void> {
  if (!supabase) return;
  const uniqueOutfits = Array.from(new Set(affectedOutfitIds.filter(Boolean)));
  const uniqueGarments = Array.from(new Set(affectedGarmentIds.filter(Boolean)));

  if (uniqueOutfits.length === 0 && uniqueGarments.length === 0) return;

  const { data, error } = await supabase
    .from('usage_records')
    .select('outfit_id, garment_ids, used_at')
    .eq('user_id', userId);

  if (error) return;

  const allRecords = (data ?? []) as Array<{
    outfit_id: string | null;
    garment_ids: string[] | null;
    used_at: string;
  }>;

  // Recalcular cada outfit afectado
  for (const outfitId of uniqueOutfits) {
    const matching = allRecords.filter((r) => r.outfit_id === outfitId);
    const count = matching.length;
    const latest =
      matching.length > 0
        ? matching.reduce(
            (max, cur) =>
              new Date(cur.used_at).getTime() > new Date(max).getTime()
                ? cur.used_at
                : max,
            matching[0].used_at
          )
        : null;

    await supabase
      .from('outfits')
      .update({ usage_count: count, last_used_at: latest })
      .eq('id', outfitId);
  }

  // Recalcular cada prenda afectada (contabilizada individualmente sin importar el outfit)
  for (const garmentId of uniqueGarments) {
    const matching = allRecords.filter(
      (r) => Array.isArray(r.garment_ids) && r.garment_ids.includes(garmentId)
    );
    const count = matching.length;
    const latest =
      matching.length > 0
        ? matching.reduce(
            (max, cur) =>
              new Date(cur.used_at).getTime() > new Date(max).getTime()
                ? cur.used_at
                : max,
            matching[0].used_at
          )
        : null;

    await supabase
      .from('garments')
      .update({ usage_count: count, last_used_at: latest })
      .eq('id', garmentId);
  }
}

export async function fetchUsageRecords(
  userId: string
): Promise<EnrichedUsageRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('usage_records')
    .select('*')
    .eq('user_id', userId)
    .order('used_at', { ascending: false });

  if (error) {
    throw new Error(`No se pudo cargar el historial de uso: ${error.message}`);
  }

  const records = (data ?? []) as UsageRecord[];
  const imagePaths: string[] = [];
  for (const rec of records) {
    for (const g of rec.garments_snapshot ?? []) {
      if (g.image_path) imagePaths.push(g.image_path);
    }
  }

  const signedMap = await createSignedPhotoUrls(imagePaths);

  return records.map((rec) => ({
    ...rec,
    signed_thumbnails: signedMap,
  }));
}

export async function fetchLaundryRecords(
  userId: string
): Promise<LaundryRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('laundry_records')
    .select('*')
    .eq('user_id', userId)
    .order('washed_at', { ascending: false });

  if (error) {
    throw new Error(
      `No se pudo cargar el historial de lavados: ${error.message}`
    );
  }

  return (data ?? []) as LaundryRecord[];
}

export async function registerUsage(
  userId: string,
  params: {
    outfit: Outfit | null;
    outfitName: string;
    garments: Garment[];
    usedAtIso?: string;
    markGarmentsDirty: boolean;
    notes?: string;
  }
): Promise<EnrichedUsageRecord> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  const usedAtIso = params.usedAtIso || new Date().toISOString();
  const garmentIds = params.garments.map((g) => g.id);
  const garmentsSnapshot = params.garments.map((g) => ({
    id: g.id,
    name: g.name,
    category_name: g.category_name,
    color: g.color,
    image_path: g.image_path,
  }));

  const { data, error } = await supabase
    .from('usage_records')
    .insert({
      user_id: userId,
      outfit_id: params.outfit?.id ?? null,
      outfit_name_snapshot: params.outfitName.trim(),
      garment_ids: garmentIds,
      garments_snapshot: garmentsSnapshot,
      used_at: usedAtIso,
      marked_dirty: params.markGarmentsDirty,
      notes: params.notes?.trim() || null,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      `No se pudo registrar el uso: ${error?.message ?? 'Error desconocido'}`
    );
  }

  // Actualizar contadores exactos del outfit y de cada prenda
  await recalculateUsageStats(
    userId,
    params.outfit ? [params.outfit.id] : [],
    garmentIds
  );

  // Si el usuario aceptó marcar las prendas como sucias
  if (params.markGarmentsDirty && params.garments.length > 0) {
    for (const garment of params.garments) {
      if (garment.cleanliness_status !== 'dirty') {
        await updateGarmentCleanliness(userId, garment, 'dirty');
      }
    }
  }

  const paths = garmentsSnapshot.map((g) => g.image_path).filter(Boolean);
  const signedMap = await createSignedPhotoUrls(paths);

  return {
    ...(data as UsageRecord),
    signed_thumbnails: signedMap,
  };
}

export async function updateUsageRecord(
  userId: string,
  record: UsageRecord,
  patch: { usedAtIso: string; notes: string }
): Promise<UsageRecord> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  const { data, error } = await supabase
    .from('usage_records')
    .update({
      used_at: patch.usedAtIso,
      notes: patch.notes.trim() || null,
    })
    .eq('id', record.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      `No se pudo corregir el registro: ${error?.message ?? 'Error desconocido'}`
    );
  }

  await recalculateUsageStats(
    userId,
    record.outfit_id ? [record.outfit_id] : [],
    record.garment_ids ?? []
  );

  return data as UsageRecord;
}

export async function deleteUsageRecord(
  userId: string,
  record: UsageRecord
): Promise<void> {
  if (!supabase) throw new Error('Supabase no está configurado.');

  const { error } = await supabase
    .from('usage_records')
    .delete()
    .eq('id', record.id);

  if (error) {
    throw new Error(`No se pudo eliminar el registro: ${error.message}`);
  }

  await recalculateUsageStats(
    userId,
    record.outfit_id ? [record.outfit_id] : [],
    record.garment_ids ?? []
  );
}

export async function batchUpdateCleanliness(
  userId: string,
  garments: Garment[],
  nextStatus: CleanlinessStatus
): Promise<Garment[]> {
  const updated: Garment[] = [];
  for (const garment of garments) {
    if (garment.cleanliness_status !== nextStatus) {
      const result = await updateGarmentCleanliness(userId, garment, nextStatus);
      updated.push(result);
    }
  }
  return updated;
}
