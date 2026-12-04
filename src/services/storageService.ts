import { supabase } from '../lib/supabase';
import { optimizeGarmentImage } from '../utils/imageOptimizer';

const BUCKET_NAME = 'garment-photos';
const SIGNED_URL_TTL_SECONDS = 3600; // 1 hora

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();

function generateFileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function uploadGarmentPhoto(
  userId: string,
  file: File
): Promise<{ path: string; originalSize: number; optimizedSize: number }> {
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const optimized = await optimizeGarmentImage(file);
  const path = `${userId}/${generateFileId()}.${optimized.extension}`;

  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(path, optimized.blob, {
      contentType: optimized.contentType,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(`No se pudo subir la fotografía: ${error.message}`);
  }

  return {
    path,
    originalSize: optimized.originalSize,
    optimizedSize: optimized.optimizedSize,
  };
}

export async function deleteGarmentPhoto(path: string): Promise<void> {
  if (!supabase || !path) return;
  signedUrlCache.delete(path);
  await supabase.storage.from(BUCKET_NAME).remove([path]);
}

export async function createSignedPhotoUrls(
  paths: string[]
): Promise<Record<string, string>> {
  if (!supabase || paths.length === 0) return {};

  const now = Date.now();
  const result: Record<string, string> = {};
  const missing: string[] = [];

  for (const rawPath of paths) {
    if (!rawPath) continue;
    const cached = signedUrlCache.get(rawPath);
    // Reusar si aún le quedan > 5 minutos de validez
    if (cached && cached.expiresAt - now > 5 * 60 * 1000) {
      result[rawPath] = cached.url;
    } else if (!missing.includes(rawPath)) {
      missing.push(rawPath);
    }
  }

  if (missing.length === 0) return result;

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrls(missing, SIGNED_URL_TTL_SECONDS);

  if (error || !data) {
    return result;
  }

  const expiresAt = now + SIGNED_URL_TTL_SECONDS * 1000;
  for (const item of data) {
    if (item.path && item.signedUrl) {
      signedUrlCache.set(item.path, { url: item.signedUrl, expiresAt });
      result[item.path] = item.signedUrl;
    }
  }

  return result;
}

export function clearPhotoUrlCache(): void {
  signedUrlCache.clear();
}
