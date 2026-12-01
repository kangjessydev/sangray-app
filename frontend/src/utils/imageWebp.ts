export const ALLOWED_RASTER_IMAGE_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

const ALLOWED_RASTER_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const FORBIDDEN_SVG_PATTERN = /svg/i;

export function isAllowedRasterImageFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  const name = (file.name || '').trim().toLowerCase();

  if (FORBIDDEN_SVG_PATTERN.test(mime) || /\.svgz?$/i.test(name)) {
    return false;
  }

  if (mime) {
    return (ALLOWED_RASTER_IMAGE_MIMES as readonly string[]).includes(mime);
  }

  return ALLOWED_RASTER_EXTENSIONS.test(name);
}

export interface CompressImageWebpOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxSizeKb?: number;
}

export interface CompressImageWebpResult {
  dataUrl: string;
  sizeKb: number;
  mimeType: string;
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal memuat gambar'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal mengonversi gambar ke Data URL'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca hasil kompresi gambar'));
    reader.readAsDataURL(blob);
  });
}

async function exportCompressedBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  }
  if (!blob) {
    throw new Error('Gagal mengekspor gambar terkompresi');
  }
  return blob;
}

/**
 * Mengubah ukuran gambar secara proporsional (maks lebar default 1000px)
 * dan mengonversinya menjadi Data URL WebP (kualitas default 0.82)
 * dengan fallback ke JPEG bila browser tidak mendukung WebP encoding.
 * Menolak format SVG atau non-raster (PNG/JPEG/WebP) sebelum diproses.
 */
export async function compressImageToWebpDataUrl(
  file: File,
  options: CompressImageWebpOptions = {},
): Promise<CompressImageWebpResult> {
  if (!isAllowedRasterImageFile(file)) {
    throw new Error('Format file tidak didukung. Gunakan gambar JPG, PNG, atau WEBP (bukan SVG).');
  }

  const maxWidth = options.maxWidth ?? 1000;
  const maxHeight = options.maxHeight ?? maxWidth;
  const initialQuality = options.quality ?? 0.82;
  const maxSizeKb = options.maxSizeKb;

  let source: ImageBitmap | HTMLImageElement;
  let naturalWidth: number;
  let naturalHeight: number;
  let shouldCloseBitmap = false;

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    source = bitmap;
    naturalWidth = bitmap.width;
    naturalHeight = bitmap.height;
    shouldCloseBitmap = true;
  } else {
    const img = await loadHtmlImage(file);
    source = img;
    naturalWidth = img.naturalWidth || img.width;
    naturalHeight = img.naturalHeight || img.height;
  }

  try {
    if (!naturalWidth || !naturalHeight) {
      throw new Error('Dimensi gambar tidak valid');
    }

    const widthScale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1;
    const heightScale = naturalHeight > maxHeight ? maxHeight / naturalHeight : 1;
    let scale = Math.min(widthScale, heightScale, 1);

    const drawScaledCanvas = (currentScale: number): HTMLCanvasElement => {
      const targetWidth = Math.max(1, Math.round(naturalWidth * currentScale));
      const targetHeight = Math.max(1, Math.round(naturalHeight * currentScale));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context tidak tersedia');
      }
      ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
      return canvas;
    };

    let canvas = drawScaledCanvas(scale);
    let blob = await exportCompressedBlob(canvas, initialQuality);

    if (maxSizeKb && blob.size > maxSizeKb * 1024) {
      const qualitySteps = [0.72, 0.62, 0.52].filter((q) => q < initialQuality);
      for (const q of qualitySteps) {
        blob = await exportCompressedBlob(canvas, q);
        if (blob.size <= maxSizeKb * 1024) break;
      }

      if (blob.size > maxSizeKb * 1024) {
        scale = scale * 0.75;
        canvas = drawScaledCanvas(scale);
        blob = await exportCompressedBlob(canvas, 0.6);
      }

      if (blob.size > maxSizeKb * 1024) {
        throw new Error(
          `Ukuran gambar setelah kompresi masih terlalu besar (${Math.ceil(blob.size / 1024)} KB, maksimal ${maxSizeKb} KB). Gunakan gambar dengan resolusi lebih kecil.`,
        );
      }
    }

    const dataUrl = await blobToDataUrl(blob);
    const sizeKb = Math.max(1, Math.round(blob.size / 1024));

    return { dataUrl, sizeKb, mimeType: blob.type || 'image/webp' };
  } finally {
    if (shouldCloseBitmap && 'close' in source) {
      source.close();
    }
  }
}
