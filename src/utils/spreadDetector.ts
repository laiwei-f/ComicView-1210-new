import { ReadingDirection } from '../types/manga';

const SAMPLE_ROWS = 160;
const BAND_COLS = 12; // each side samples an inward band mapped into 12 columns
const MARGIN_SKIP_RATIO = 0.06; // skip top/bottom 6% to ignore page numbers/headers
const MAX_VERTICAL_SHIFT = 5; // +-5 rows (~+-3.1% height) vertical alignment tolerance

/**
 * Computes Pearson correlation (ZNCC) between two equal-length arrays over [start, end).
 */
function computeZncc(
  a: Float32Array,
  b: Float32Array,
  startA: number,
  startB: number,
  len: number
): number {
  if (len <= 4) return 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < len; i++) {
    sumA += a[startA + i];
    sumB += b[startB + i];
  }
  const meanA = sumA / len;
  const meanB = sumB / len;

  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < len; i++) {
    const da = a[startA + i] - meanA;
    const db = b[startB + i] - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }

  const denom = Math.sqrt(varA * varB);
  if (denom < 1e-3) return 0;
  return cov / denom;
}

/**
 * Inspects two loaded manga page images to determine whether they are left/right halves
 * of a single panoramic double-page spread.
 *
 * Upgraded pipeline for both lossless and degraded/cropped scans:
 * 1. Auto-trims narrow white/black/flat gutter margins (up to ~3% width) caused by scan cropping or missing border pixels.
 * 2. Applies bilinear downsampling + 3-tap vertical smoothing + 2-column pooling to suppress JPEG block noise & screentones.
 * 3. Evaluates ZNCC (Zero-Mean Normalized Cross-Correlation) + horizontal panel/edge continuity + normalized luma agreement
 *    across a +-3% vertical sliding window so exposure shifts and slight vertical scan misalignment do not break detection.
 */
export function detectSeamContinuity(
  firstImg: HTMLImageElement,
  secondImg: HTMLImageElement,
  direction: ReadingDirection
): boolean {
  const w1 = firstImg.naturalWidth;
  const h1 = firstImg.naturalHeight;
  const w2 = secondImg.naturalWidth;
  const h2 = secondImg.naturalHeight;

  if (!w1 || !h1 || !w2 || !h2) return false;

  // 1. Both halves must be portrait/near-square (a wide landscape image is already a full spread)
  if (w1 > h1 * 1.06 || w2 > h2 * 1.06) return false;

  // 2. Both pages must have closely matching dimensions / aspect ratios
  const heightRatio = Math.min(h1, h2) / Math.max(h1, h2);
  if (heightRatio < 0.90) return false;

  const ar1 = h1 / w1;
  const ar2 = h2 / w2;
  if (Math.abs(ar1 - ar2) > 0.14) return false;

  // 3. Determine which physical vertical edges meet at the center spine:
  //    - RTL: firstImg is on RIGHT (check its LEFT edge), secondImg is on LEFT (check its RIGHT edge)
  //    - LTR: firstImg is on LEFT (check its RIGHT edge), secondImg is on RIGHT (check its LEFT edge)
  const firstOnRight = direction === 'rtl';
  const bandW1 = Math.max(12, Math.min(32, Math.round(w1 * 0.03)));
  const bandW2 = Math.max(12, Math.min(32, Math.round(w2 * 0.03)));

  const sx1 = firstOnRight ? 0 : Math.max(0, w1 - bandW1);
  const sx2 = firstOnRight ? Math.max(0, w2 - bandW2) : 0;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = BAND_COLS * 2; // cols 0..11 = firstImg band, cols 12..23 = secondImg band
    canvas.height = SAMPLE_ROWS;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';

    const sy1 = Math.round(h1 * MARGIN_SKIP_RATIO);
    const sh1 = Math.max(24, Math.round(h1 * (1 - MARGIN_SKIP_RATIO * 2)));
    const sy2 = Math.round(h2 * MARGIN_SKIP_RATIO);
    const sh2 = Math.max(24, Math.round(h2 * (1 - MARGIN_SKIP_RATIO * 2)));

    ctx.drawImage(firstImg, sx1, sy1, bandW1, sh1, 0, 0, BAND_COLS, SAMPLE_ROWS);
    ctx.drawImage(secondImg, sx2, sy2, bandW2, sh2, BAND_COLS, 0, BAND_COLS, SAMPLE_ROWS);

    const data = ctx.getImageData(0, 0, BAND_COLS * 2, SAMPLE_ROWS).data;
    const stride = BAND_COLS * 2 * 4;

    // Helper to get column index from spine inward (d = 0 is closest to spine)
    const getCol1 = (d: number) => (firstOnRight ? d : BAND_COLS - 1 - d);
    const getCol2 = (d: number) => BAND_COLS + (firstOnRight ? BAND_COLS - 1 - d : d);

    // 4. Auto-trim dead gutter margins (up to inward index 5 of 12, i.e., ~1.5% page width)
    const findActiveStartOffset = (getCol: (d: number) => number): number => {
      for (let d = 0; d <= 5; d++) {
        const col = getCol(d);
        let nonBlank = 0;
        let sumL = 0;
        let sumLSq = 0;
        for (let y = 0; y < SAMPLE_ROWS; y++) {
          const idx = y * stride + col * 4;
          const l = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          sumL += l;
          sumLSq += l * l;
          if (l <= 240 && l >= 15) nonBlank++;
        }
        const mean = sumL / SAMPLE_ROWS;
        const std = Math.sqrt(Math.max(0, sumLSq / SAMPLE_ROWS - mean * mean));
        if (nonBlank >= SAMPLE_ROWS * 0.14 && std >= 7) {
          return d;
        }
      }
      return 0;
    };

    const trim1 = findActiveStartOffset(getCol1);
    const trim2 = findActiveStartOffset(getCol2);

    // 5. Fast-path check on outer spine columns (when no gutter border was trimmed)
    if (trim1 === 0 && trim2 === 0) {
      const c1 = getCol1(0);
      const c2 = getCol2(0);
      let nonBlank = 0;
      let totalDiff = 0;
      let matched = 0;
      let sumL1 = 0;
      let sumL1Sq = 0;

      for (let y = 0; y < SAMPLE_ROWS; y++) {
        const i1 = y * stride + c1 * 4;
        const i2 = y * stride + c2 * 4;
        const r1 = data[i1], g1 = data[i1 + 1], b1 = data[i1 + 2];
        const r2 = data[i2], g2 = data[i2 + 1], b2 = data[i2 + 2];
        const l1 = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
        const l2 = 0.299 * r2 + 0.587 * g2 + 0.114 * b2;
        sumL1 += l1;
        sumL1Sq += l1 * l1;
        const bothWhite = l1 > 240 && l2 > 240;
        const bothBlack = l1 < 15 && l2 < 15;
        if (!bothWhite && !bothBlack) {
          nonBlank++;
          const diff = (Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2)) / 3;
          totalDiff += diff;
          if (diff <= 26) matched++;
        }
      }
      const mean1 = sumL1 / SAMPLE_ROWS;
      const std1 = Math.sqrt(Math.max(0, sumL1Sq / SAMPLE_ROWS - mean1 * mean1));
      if (
        nonBlank >= SAMPLE_ROWS * 0.18 &&
        std1 >= 9 &&
        totalDiff / nonBlank <= 22 &&
        matched / nonBlank >= 0.74
      ) {
        return true;
      }
    }

    // 6. Build 2-column pooled + 3-tap vertically smoothed luminance profiles for noise/screentone resilience
    const rawL1 = new Float32Array(SAMPLE_ROWS);
    const rawL2 = new Float32Array(SAMPLE_ROWS);
    const col1a = getCol1(trim1);
    const col1b = getCol1(Math.min(BAND_COLS - 1, trim1 + 1));
    const col2a = getCol2(trim2);
    const col2b = getCol2(Math.min(BAND_COLS - 1, trim2 + 1));

    let nonBlank1 = 0;
    let nonBlank2 = 0;
    for (let y = 0; y < SAMPLE_ROWS; y++) {
      const i1a = y * stride + col1a * 4;
      const i1b = y * stride + col1b * 4;
      const l1 =
        (0.299 * (data[i1a] + data[i1b]) +
          0.587 * (data[i1a + 1] + data[i1b + 1]) +
          0.114 * (data[i1a + 2] + data[i1b + 2])) *
        0.5;
      rawL1[y] = l1;
      if (l1 <= 240 && l1 >= 15) nonBlank1++;

      const i2a = y * stride + col2a * 4;
      const i2b = y * stride + col2b * 4;
      const l2 =
        (0.299 * (data[i2a] + data[i2b]) +
          0.587 * (data[i2a + 1] + data[i2b + 1]) +
          0.114 * (data[i2a + 2] + data[i2b + 2])) *
        0.5;
      rawL2[y] = l2;
      if (l2 <= 240 && l2 >= 15) nonBlank2++;
    }

    // Reject blank or mostly-empty margins on either side
    if (nonBlank1 < SAMPLE_ROWS * 0.18 || nonBlank2 < SAMPLE_ROWS * 0.18) {
      return false;
    }

    const smoothL1 = new Float32Array(SAMPLE_ROWS);
    const smoothL2 = new Float32Array(SAMPLE_ROWS);
    for (let y = 0; y < SAMPLE_ROWS; y++) {
      const ym = Math.max(0, y - 1);
      const yp = Math.min(SAMPLE_ROWS - 1, y + 1);
      smoothL1[y] = (rawL1[ym] + 2 * rawL1[y] + rawL1[yp]) * 0.25;
      smoothL2[y] = (rawL2[ym] + 2 * rawL2[y] + rawL2[yp]) * 0.25;
    }

    // Check variance of both smoothed profiles so flat paper borders don't correlate by accident
    let sum1 = 0, sumSq1 = 0, sum2 = 0, sumSq2 = 0;
    for (let y = 0; y < SAMPLE_ROWS; y++) {
      sum1 += smoothL1[y];
      sumSq1 += smoothL1[y] * smoothL1[y];
      sum2 += smoothL2[y];
      sumSq2 += smoothL2[y] * smoothL2[y];
    }
    const mean1 = sum1 / SAMPLE_ROWS;
    const mean2 = sum2 / SAMPLE_ROWS;
    const std1 = Math.sqrt(Math.max(0, sumSq1 / SAMPLE_ROWS - mean1 * mean1));
    const std2 = Math.sqrt(Math.max(0, sumSq2 / SAMPLE_ROWS - mean2 * mean2));
    if (std1 < 8 || std2 < 8) return false;

    // Vertical derivative (detects horizontal panel borders and ink lines crossing the spine)
    const grad1 = new Float32Array(SAMPLE_ROWS);
    const grad2 = new Float32Array(SAMPLE_ROWS);
    for (let y = 1; y < SAMPLE_ROWS - 1; y++) {
      grad1[y] = smoothL1[y + 1] - smoothL1[y - 1];
      grad2[y] = smoothL2[y + 1] - smoothL2[y - 1];
    }

    // 7. Sliding window alignment over dy in [-MAX_VERTICAL_SHIFT, +MAX_VERTICAL_SHIFT]
    const overlapLen = SAMPLE_ROWS - MAX_VERTICAL_SHIFT * 2;
    const start1 = MAX_VERTICAL_SHIFT;

    let bestScore = -1;
    let bestZncc = -1;
    let bestEdgeCorr = -1;
    let bestNormMatchRatio = 0;

    for (let dy = -MAX_VERTICAL_SHIFT; dy <= MAX_VERTICAL_SHIFT; dy++) {
      const start2 = MAX_VERTICAL_SHIFT + dy;
      const zncc = computeZncc(smoothL1, smoothL2, start1, start2, overlapLen);
      const edgeCorr = computeZncc(grad1, grad2, start1, start2, overlapLen);

      // Gain-and-offset normalized luminance match ratio (handles exposure/contrast shifts)
      let s1 = 0, s2 = 0, sq1 = 0, sq2 = 0;
      for (let i = 0; i < overlapLen; i++) {
        const v1 = smoothL1[start1 + i];
        const v2 = smoothL2[start2 + i];
        s1 += v1; s2 += v2;
        sq1 += v1 * v1; sq2 += v2 * v2;
      }
      const m1 = s1 / overlapLen;
      const m2 = s2 / overlapLen;
      const d1 = Math.sqrt(Math.max(1e-3, sq1 / overlapLen - m1 * m1));
      const d2 = Math.sqrt(Math.max(1e-3, sq2 / overlapLen - m2 * m2));
      const gain = Math.max(0.6, Math.min(1.6, d1 / d2));

      let normMatches = 0;
      let normCount = 0;
      for (let i = 0; i < overlapLen; i++) {
        const v1 = smoothL1[start1 + i];
        const v2Aligned = (smoothL2[start2 + i] - m2) * gain + m1;
        if (!(v1 > 240 && v2Aligned > 240) && !(v1 < 15 && v2Aligned < 15)) {
          normCount++;
          if (Math.abs(v1 - v2Aligned) <= 28) {
            normMatches++;
          }
        }
      }
      const normMatchRatio = normCount > 0 ? normMatches / normCount : 0;

      const combinedScore = zncc * 0.55 + Math.max(0, edgeCorr) * 0.25 + normMatchRatio * 0.2;
      if (combinedScore > bestScore) {
        bestScore = combinedScore;
        bestZncc = zncc;
        bestEdgeCorr = edgeCorr;
        bestNormMatchRatio = normMatchRatio;
      }
    }

    // Accept when waveform correlation + structural edge / normalized luminance alignment confirm continuity
    if (bestZncc >= 0.78 && bestNormMatchRatio >= 0.62) return true;
    if (bestZncc >= 0.68 && bestEdgeCorr >= 0.36 && bestNormMatchRatio >= 0.66) return true;
    if (bestZncc >= 0.64 && bestEdgeCorr >= 0.50 && bestNormMatchRatio >= 0.60) return true;

    return false;
  } catch {
    return false;
  }
}
