/**
 * Eliminación de fondo 100% en el navegador mediante IA (ONNX/WASM).
 * - Carga diferida (lazy import) para no afectar la velocidad inicial de la app.
 * - Pre-escala fotos pesadas de celular a máx. 1024px para rapidez y bajo consumo de memoria en iPhone/Android.
 * - Recorta márgenes transparentes sobrantes y centra la prenda con margen equilibrado de catálogo.
 */

export interface BackgroundRemovalProgress {
  percent: number;
  label: string;
}

const SEGMENTATION_MAX_SIDE = 1024;
const STUDIO_CANVAS_WIDTH = 960;
const STUDIO_CANVAS_HEIGHT = 1200; // Relación 4:5 ideal para tarjetas de Mi clóset

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo cargar la imagen para quitar el fondo.'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo exportar la imagen recortada.'));
      },
      type,
      quality
    );
  });
}

async function downscaleForSegmentation(blob: Blob): Promise<Blob> {
  const img = await loadImageFromBlob(blob);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width <= SEGMENTATION_MAX_SIDE && height <= SEGMENTATION_MAX_SIDE) {
    return blob;
  }

  const ratio = Math.min(
    SEGMENTATION_MAX_SIDE / width,
    SEGMENTATION_MAX_SIDE / height
  );
  width = Math.max(1, Math.round(width * ratio));
  height = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return blob;

  ctx.drawImage(img, 0, 0, width, height);
  return canvasToBlob(canvas, 'image/png');
}

/**
 * Detecta la caja delimitadora real de la prenda recortada (alpha > 18)
 * y la centra limpiamente en un lienzo transparente 4:5 con margen uniforme.
 */
async function frameCutoutStudioCanvas(cutoutBlob: Blob): Promise<File> {
  const img = await loadImageFromBlob(cutoutBlob);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) {
    return new File([cutoutBlob], 'garment-cutout.png', { type: 'image/png' });
  }

  srcCtx.drawImage(img, 0, 0);
  const imageData = srcCtx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += 1) {
    const rowOffset = y * w * 4;
    for (let x = 0; x < w; x += 1) {
      const alpha = imageData[rowOffset + x * 4 + 3];
      if (alpha > 18) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Si no se detectó sujeto válido, devolver el resultado sin reencuadrar
  if (maxX <= minX || maxY <= minY) {
    return new File([cutoutBlob], 'garment-cutout.png', { type: 'image/png' });
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = STUDIO_CANVAS_WIDTH;
  outCanvas.height = STUDIO_CANVAS_HEIGHT;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return new File([cutoutBlob], 'garment-cutout.png', { type: 'image/png' });
  }

  // Dejar 9% de margen respirable por lado para que nunca se corten mangas ni puntas
  const padX = STUDIO_CANVAS_WIDTH * 0.09;
  const padY = STUDIO_CANVAS_HEIGHT * 0.09;
  const availW = STUDIO_CANVAS_WIDTH - padX * 2;
  const availH = STUDIO_CANVAS_HEIGHT - padY * 2;

  const scale = Math.min(availW / cropW, availH / cropH);
  const drawW = Math.round(cropW * scale);
  const drawH = Math.round(cropH * scale);
  const drawX = Math.round((STUDIO_CANVAS_WIDTH - drawW) / 2);
  const drawY = Math.round((STUDIO_CANVAS_HEIGHT - drawH) / 2);

  outCtx.clearRect(0, 0, STUDIO_CANVAS_WIDTH, STUDIO_CANVAS_HEIGHT);
  outCtx.drawImage(
    srcCanvas,
    minX,
    minY,
    cropW,
    cropH,
    drawX,
    drawY,
    drawW,
    drawH
  );

  const framedBlob = await canvasToBlob(outCanvas, 'image/png');
  return new File([framedBlob], 'garment-cutout.png', { type: 'image/png' });
}

export async function removeGarmentBackground(
  source: File | string,
  onProgress?: (state: BackgroundRemovalProgress) => void
): Promise<File> {
  onProgress?.({ percent: 5, label: 'Preparando fotografía...' });

  let inputBlob: Blob;
  if (typeof source === 'string') {
    const response = await fetch(source);
    if (!response.ok) {
      throw new Error('No se pudo descargar la imagen actual de la prenda.');
    }
    inputBlob = await response.blob();
  } else {
    inputBlob = source;
  }

  const resizedInput = await downscaleForSegmentation(inputBlob);
  onProgress?.({ percent: 12, label: 'Cargando motor de recorte IA...' });

  const { removeBackground } = await import('@imgly/background-removal');

  const cutoutBlob = await removeBackground(resizedInput, {
    model: 'isnet_quint8',
    device: 'cpu',
    proxyToWorker: true,
    output: {
      format: 'image/png',
      quality: 0.92,
    },
    progress: (key: string, current: number, total: number) => {
      if (!onProgress) return;
      const ratio = total > 0 ? Math.min(1, current / total) : 0;
      if (key.startsWith('fetch:')) {
        const pct = Math.round(15 + ratio * 55);
        onProgress({
          percent: pct,
          label: 'Descargando modelo IA (solo la primera vez)...',
        });
      } else if (key.startsWith('compute:')) {
        const pct = Math.round(72 + ratio * 20);
        onProgress({
          percent: pct,
          label: 'Eliminando fondo de la prenda...',
        });
      }
    },
  });

  onProgress?.({ percent: 94, label: 'Centrando prenda en lienzo limpio...' });
  const framedFile = await frameCutoutStudioCanvas(cutoutBlob);
  onProgress?.({ percent: 100, label: 'Fondo eliminado' });

  return framedFile;
}
