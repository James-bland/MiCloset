/**
 * Optimizador de fotografías del lado del cliente.
 * - Redimensiona a máximo 1200px por lado.
 * - Comprime a WebP (con respaldo JPEG para fotos opacas o PNG para recortes transparentes).
 * - Preserva el canal alfa cuando la imagen tiene fondo transparente (Background Remover).
 */

export interface OptimizedImageResult {
  blob: Blob;
  contentType: string;
  extension: string;
  width: number;
  height: number;
  originalSize: number;
  optimizedSize: number;
}

const MAX_DIMENSION = 1200;
const QUALITY = 0.84;

function loadImageElement(source: Blob | File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(source);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function optimizeGarmentImage(
  file: File,
  options?: { preserveAlpha?: boolean }
): Promise<OptimizedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo seleccionado debe ser una imagen válida.');
  }

  const preserveAlpha =
    options?.preserveAlpha ??
    (file.type === 'image/png' || file.type === 'image/webp');

  const img = await loadImageElement(file);

  let targetWidth = img.naturalWidth || img.width;
  let targetHeight = img.naturalHeight || img.height;

  if (targetWidth > MAX_DIMENSION || targetHeight > MAX_DIMENSION) {
    const ratio = Math.min(
      MAX_DIMENSION / targetWidth,
      MAX_DIMENSION / targetHeight
    );
    targetWidth = Math.max(1, Math.round(targetWidth * ratio));
    targetHeight = Math.max(1, Math.round(targetHeight * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo procesar la fotografía en este navegador.');
  }

  if (preserveAlpha) {
    ctx.clearRect(0, 0, targetWidth, targetHeight);
  } else {
    // Fondo blanco limpio para fotos opacas antes de compresión
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // WebP soporta transparencia completa con peso muy ligero
  let blob = await canvasToBlob(canvas, 'image/webp', QUALITY);
  let contentType = 'image/webp';
  let extension = 'webp';

  if (!blob || blob.type !== 'image/webp') {
    if (preserveAlpha) {
      blob = await canvasToBlob(canvas, 'image/png');
      contentType = 'image/png';
      extension = 'png';
    } else {
      blob = await canvasToBlob(canvas, 'image/jpeg', QUALITY);
      contentType = 'image/jpeg';
      extension = 'jpg';
    }
  }

  if (!blob) {
    throw new Error('No se pudo comprimir la fotografía.');
  }

  return {
    blob,
    contentType,
    extension,
    width: targetWidth,
    height: targetHeight,
    originalSize: file.size,
    optimizedSize: blob.size,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
