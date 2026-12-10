/**
 * Converts an image source (Blob, File, or ObjectURL/DataURL) into a tightly compressed
 * WebP binary (targeting <= 65 KB, i.e. 几十KB) while preserving the exact original pixel dimensions.
 */
const TARGET_MAX_BYTES = 65 * 1024; // 65 KB target ceiling

export async function convertImageToWebp(
  source: Blob | string,
  initialQuality = 0.65
): Promise<{ bytes: Uint8Array; objectUrl: string; width: number; height: number } | null> {
  const srcUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
  const shouldRevokeSrc = typeof source !== 'string';

  try {
    const img = await loadImageElement(srcUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) return null;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);

    const encodeAt = (q: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/webp', q));

    // Try initial quality first
    let bestBlob = await encodeAt(initialQuality);
    if (!bestBlob) return null;

    // If larger than ~65 KB, iteratively step down quality (and binary refine) to get down into几十KB
    if (bestBlob.size > TARGET_MAX_BYTES) {
      const qualitySteps = [0.46, 0.32, 0.22, 0.14, 0.08, 0.04, 0.01];
      for (const q of qualitySteps) {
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
    if (shouldRevokeSrc) {
      URL.revokeObjectURL(srcUrl);
    }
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
