/**
 * Converts an image source (Blob, File, or ObjectURL/DataURL) into a tightly compressed
 * WebP binary (targeting <= 65 KB, i.e. 几十KB) while preserving the exact original pixel dimensions.
 */
const TARGET_MAX_BYTES = 65 * 1024; // 65 KB target ceiling

export async function convertImageToWebp(
  source: Blob | string,
  initialQuality = 0.65
): Promise<{ bytes: Uint8Array; objectUrl: string; width: number; height: number } | null> {
  // Fast-path: already compact WebP under target ceiling
  if (source instanceof Blob && source.type === 'image/webp' && source.size > 0 && source.size <= TARGET_MAX_BYTES) {
    try {
      const dims = await probeImageDimensions(source);
      if (dims) {
        const buf = new Uint8Array(await source.arrayBuffer());
        return {
          bytes: buf,
          objectUrl: URL.createObjectURL(source),
          width: dims.width,
          height: dims.height,
        };
      }
    } catch {
      // fall through to normal encode
    }
  }

  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;
  let srcUrl: string | null = null;

  try {
    let width = 0;
    let height = 0;

    if (source instanceof Blob && typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(source);
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      srcUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
      fallbackImg = await loadImageElement(srcUrl);
      width = fallbackImg.naturalWidth || fallbackImg.width;
      height = fallbackImg.naturalHeight || fallbackImg.height;
    }

    if (!width || !height) return null;

    const drawable: CanvasImageSource = bitmap || fallbackImg!;
    const encodeAt = await createCanvasEncoder(drawable, width, height);
    if (!encodeAt) return null;

    // Choose smart initial quality based on pixel count to avoid redundant slow high-q encodes
    const pixels = width * height;
    const smartStartQ =
      pixels >= 4_500_000 ? Math.min(initialQuality, 0.3) : pixels >= 1_800_000 ? Math.min(initialQuality, 0.45) : initialQuality;

    let bestBlob = await encodeAt(smartStartQ);
    if (!bestBlob) return null;

    // At most 3 rapid steps down to hit <= 65 KB instead of 8 linear encodes
    if (bestBlob.size > TARGET_MAX_BYTES) {
      const quickSteps = smartStartQ <= 0.32 ? [0.14, 0.05, 0.01] : [0.24, 0.09, 0.02];
      for (const q of quickSteps) {
        const candidate = await encodeAt(q);
        if (!candidate) continue;
        bestBlob = candidate;
        if (candidate.size <= TARGET_MAX_BYTES) {
          break;
        }
      }
    }

    const buffer = await bestBlob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const objectUrl = URL.createObjectURL(bestBlob);

    return { bytes, objectUrl, width, height };
  } catch (err) {
    console.error('WebP conversion failed:', err);
    return null;
  } finally {
    bitmap?.close();
    if (srcUrl && typeof source !== 'string') {
      URL.revokeObjectURL(srcUrl);
    }
  }
}

async function createCanvasEncoder(
  drawable: CanvasImageSource,
  width: number,
  height: number
): Promise<((q: number) => Promise<Blob | null>) | null> {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const offscreen = new OffscreenCanvas(width, height);
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.drawImage(drawable, 0, 0, width, height);
        return (q: number) => offscreen.convertToBlob({ type: 'image/webp', quality: q });
      }
    } catch {
      // fall through to HTMLCanvasElement
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(drawable, 0, 0, width, height);

  return (q: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/webp', q));
}

async function probeImageDimensions(blob: Blob): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(blob);
    const res = { width: bmp.width, height: bmp.height };
    bmp.close();
    return res.width && res.height ? res : null;
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(url);
    return img.naturalWidth && img.naturalHeight
      ? { width: img.naturalWidth, height: img.naturalHeight }
      : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export function sanitizeCoverFileName(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 72);
  return `${safe}.webp`;
}

export function sanitizeCustomCoverFileName(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `custom_${safe}.webp`;
}
