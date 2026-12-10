import { ReadingDirection } from '../types/manga';

const SAMPLE_HEIGHT = 240;
const MARGIN_SKIP_RATIO = 0.06; // skip top/bottom 6% to ignore page numbers/headers

/**
 * Inspects two loaded manga page images to determine whether they are left/right halves
 * of a single panoramic double-page spread.
 *
 * Uses a fast 2x240px seam-strip blit (<1-2ms) and rejects blank white/black page margins
 * so regular adjacent single pages are not falsely stitched.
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
  if (w1 > h1 * 1.04 || w2 > h2 * 1.04) return false;

  // 2. Both pages must have closely matching dimensions / aspect ratios
  const heightRatio = Math.min(h1, h2) / Math.max(h1, h2);
  if (heightRatio < 0.92) return false;

  const ar1 = h1 / w1;
  const ar2 = h2 / w2;
  if (Math.abs(ar1 - ar2) > 0.1) return false;

  // 3. Determine which physical vertical edges meet at the center spine:
  //    - RTL (Japanese right-to-left): firstImg is on RIGHT (check its LEFT edge), secondImg is on LEFT (check its RIGHT edge)
  //    - LTR (Left-to-right): firstImg is on LEFT (check its RIGHT edge), secondImg is on RIGHT (check its LEFT edge)
  const firstOnRight = direction === 'rtl';
  const stripWidth1 = Math.max(2, Math.min(4, Math.round(w1 * 0.003)));
  const stripWidth2 = Math.max(2, Math.min(4, Math.round(w2 * 0.003)));

  const sx1 = firstOnRight ? 0 : Math.max(0, w1 - stripWidth1);
  const sx2 = firstOnRight ? Math.max(0, w2 - stripWidth2) : 0;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 4; // cols 0..1 = firstImg strip, cols 2..3 = secondImg strip
    canvas.height = SAMPLE_HEIGHT;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;

    const sy1 = Math.round(h1 * MARGIN_SKIP_RATIO);
    const sh1 = Math.max(16, Math.round(h1 * (1 - MARGIN_SKIP_RATIO * 2)));
    const sy2 = Math.round(h2 * MARGIN_SKIP_RATIO);
    const sh2 = Math.max(16, Math.round(h2 * (1 - MARGIN_SKIP_RATIO * 2)));

    // Draw firstImg edge into columns [0, 1] and secondImg edge into columns [2, 3]
    ctx.drawImage(firstImg, sx1, sy1, stripWidth1, sh1, 0, 0, 2, SAMPLE_HEIGHT);
    ctx.drawImage(secondImg, sx2, sy2, stripWidth2, sh2, 2, 0, 2, SAMPLE_HEIGHT);

    const data = ctx.getImageData(0, 0, 4, SAMPLE_HEIGHT).data;

    // Outer edge column indices depend on which side touches the spine:
    // If firstOnRight: spine-touching col of firstImg is col 0 (leftmost); spine-touching col of secondImg is col 3 (rightmost)
    // If !firstOnRight (LTR): spine-touching col of firstImg is col 1 (rightmost); spine-touching col of secondImg is col 2 (leftmost)
    const c1Outer = firstOnRight ? 0 : 1;
    const c1Inner = firstOnRight ? 1 : 0;
    const c2Outer = firstOnRight ? 3 : 2;
    const c2Inner = firstOnRight ? 2 : 3;

    let nonBlankRows = 0;
    let totalDiffOuter = 0;
    let totalDiffInner = 0;
    let matchedRowsOuter = 0;
    let matchedRowsInner = 0;
    let sumLuma = 0;
    let sumLumaSq = 0;

    for (let y = 0; y < SAMPLE_HEIGHT; y++) {
      const rowBase = y * 4 * 4;

      const idx1O = rowBase + c1Outer * 4;
      const idx1I = rowBase + c1Inner * 4;
      const idx2O = rowBase + c2Outer * 4;
      const idx2I = rowBase + c2Inner * 4;

      const r1O = data[idx1O];
      const g1O = data[idx1O + 1];
      const b1O = data[idx1O + 2];
      const luma1O = 0.299 * r1O + 0.587 * g1O + 0.114 * b1O;

      const r2O = data[idx2O];
      const g2O = data[idx2O + 1];
      const b2O = data[idx2O + 2];
      const luma2O = 0.299 * r2O + 0.587 * g2O + 0.114 * b2O;

      const r1I = data[idx1I];
      const g1I = data[idx1I + 1];
      const b1I = data[idx1I + 2];
      const luma1I = 0.299 * r1I + 0.587 * g1I + 0.114 * b1I;

      const r2I = data[idx2I];
      const g2I = data[idx2I + 1];
      const b2I = data[idx2I + 2];
      const luma2I = 0.299 * r2I + 0.587 * g2I + 0.114 * b2I;

      sumLuma += luma1I;
      sumLumaSq += luma1I * luma1I;

      // Ignore rows where both edges are flat pure white or flat pure black margin
      const bothWhiteMargin = luma1O > 240 && luma2O > 240 && luma1I > 240 && luma2I > 240;
      const bothBlackMargin = luma1O < 16 && luma2O < 16 && luma1I < 16 && luma2I < 16;

      if (!bothWhiteMargin && !bothBlackMargin) {
        nonBlankRows++;
        const diffO = (Math.abs(r1O - r2O) + Math.abs(g1O - g2O) + Math.abs(b1O - b2O)) / 3;
        const diffI = (Math.abs(r1I - r2I) + Math.abs(g1I - g2I) + Math.abs(b1I - b2I)) / 3;

        totalDiffOuter += diffO;
        totalDiffInner += diffI;

        if (diffO <= 28) matchedRowsOuter++;
        if (diffI <= 28) matchedRowsInner++;
      }
    }

    // Must have meaningful non-blank artwork crossing the gutter (at least 18% of height)
    if (nonBlankRows < SAMPLE_HEIGHT * 0.18) return false;

    // Also reject uniform flat-toned margins (e.g. off-white paper scan borders with no drawing)
    const meanLuma = sumLuma / SAMPLE_HEIGHT;
    const variance = Math.max(0, sumLumaSq / SAMPLE_HEIGHT - meanLuma * meanLuma);
    const lumaStdDev = Math.sqrt(variance);
    if (lumaStdDev < 9) return false;

    const avgDiffOuter = totalDiffOuter / nonBlankRows;
    const avgDiffInner = totalDiffInner / nonBlankRows;
    const matchRatioOuter = matchedRowsOuter / nonBlankRows;
    const matchRatioInner = matchedRowsInner / nonBlankRows;

    // Pick stronger seam alignment (outer handles clean crop; inner handles 1px scan trim)
    const bestAvgDiff = Math.min(avgDiffOuter, avgDiffInner);
    const bestMatchRatio = Math.max(matchRatioOuter, matchRatioInner);

    return bestAvgDiff <= 24 && bestMatchRatio >= 0.72;
  } catch {
    return false;
  }
}
