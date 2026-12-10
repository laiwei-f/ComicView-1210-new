/**
 * Converts an image source (Blob, File, or ObjectURL/DataURL) into a smaller-filesize
 * WebP binary while preserving the exact original pixel dimensions (width x height).
 */
export async function convertImageToWebp(
  source: Blob | string,
  quality = 0.78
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

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/webp', quality)
    );

    if (!webpBlob) return null;

    const buffer = await webpBlob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const objectUrl = URL.createObjectURL(webpBlob);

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
