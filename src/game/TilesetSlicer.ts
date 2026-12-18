import type { ChibiAnimState, SpriteDirection } from './types';

export interface CellRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OpaqueBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  empty: boolean;
}

export interface ChibiFrameSpec {
  row: number;
  col: number;
  flipX: boolean;
  /** Subtle dynamic transform polish applied to the sliced sprite image (no geometric drawing!) */
  bobPx: number;
  leanRad: number;
  stretchX: number;
  stretchY: number;
}

export interface FloodFillOptions {
  /** Luminance threshold above which near-white pixels are considered background (default 236) */
  whiteThreshold?: number;
  /** Max RGB channel spread allowed for neutral white background (default 28) */
  maxChroma?: number;
  /** If true, also clears enclosed interior pure-white pockets (ideal for grass tufts with no white petals) */
  clearEnclosedWhite?: boolean;
}

/**
 * Pure grid calculator for slicing an N x M tileset image into cell rectangles.
 */
export function computeCellRect(
  sheetWidth: number,
  sheetHeight: number,
  cols: number,
  rows: number,
  col: number,
  row: number,
  insetPx = 0,
): CellRect {
  const cellW = sheetWidth / cols;
  const cellH = sheetHeight / rows;
  const x = Math.floor(col * cellW) + insetPx;
  const y = Math.floor(row * cellH) + insetPx;
  const right = Math.floor((col + 1) * cellW) - insetPx;
  const bottom = Math.floor((row + 1) * cellH) - insetPx;
  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    w: Math.max(1, right - Math.max(0, x)),
    h: Math.max(1, bottom - Math.max(0, y)),
  };
}

/**
 * Pure border BFS flood-fill white background remover operating directly on an RGBA pixel buffer.
 * Preserves enclosed interior white highlights (chibi eye sclera, specular glints, white daisy petals)
 * while smoothly feathering anti-aliased dark-ink fringe pixels so sliced sprites have zero white halo!
 */
export function removeWhiteBackgroundFloodFill(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: FloodFillOptions = {},
): void {
  const whiteThreshold = options.whiteThreshold ?? 234;
  const maxChroma = options.maxChroma ?? 30;
  const clearEnclosedWhite = options.clearEnclosedWhite ?? false;

  const total = width * height;
  if (total === 0) return;

  const isBgPixel = (idx: number): boolean => {
    const o = idx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return minC >= whiteThreshold && maxC - minC <= maxChroma;
  };

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueueIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (isBgPixel(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed flood-fill from all 4 outer borders of the sliced tile
  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    rgba[idx * 4 + 3] = 0; // Transparent!

    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x + 1 < width) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y + 1 < height) enqueueIfBg(x, y + 1);
  }

  // Optional pass for foliage tiles (e.g. grass tufts) that have tiny enclosed white pockets between blades
  if (clearEnclosedWhite) {
    for (let idx = 0; idx < total; idx++) {
      if (visited[idx]) continue;
      const o = idx * 4;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (minC >= 232 && maxC - minC <= 24) {
        visited[idx] = 1;
        rgba[o + 3] = 0;
      }
    }
  }

  // 1-pixel anti-aliased fringe feathering & white-halo decontamination along cutout edges
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (visited[idx]) continue;

      const touchesBg =
        visited[idx - 1] ||
        visited[idx + 1] ||
        visited[idx - width] ||
        visited[idx + width];
      if (!touchesBg) continue;

      const o = idx * 4;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const lum = (r + g + b) / 3;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);

      // Soften bright gray/white JPEG-compression fringe pixels touching the removed background
      if (lum > 185 && chroma < 38) {
        const factor = Math.max(0, Math.min(1, (240 - lum) / 55));
        rgba[o + 3] = Math.round(rgba[o + 3] * factor);
        // Darken residual fringe slightly toward crisp ink so zero white halo appears over green grass
        rgba[o] = Math.round(r * 0.55);
        rgba[o + 1] = Math.round(g * 0.55);
        rgba[o + 2] = Math.round(b * 0.55);
      }
    }
  }
}

/**
 * Computes the tight non-transparent bounding box of a sliced sprite cell
 * so every sliced frame can be normalized and bottom-center grounded with zero jitter.
 */
export function computeOpaqueBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 24,
): OpaqueBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const a = rgba[(rowOff + x) * 4 + 3];
      if (a >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, empty: true };
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    empty: false,
  };
}

/**
 * Pure deterministic selector mapping 8-direction facing + animation state + gait phase
 * to the exact cell `(row, col)` and horizontal flip of our 4x4 Chibi animation tileset:
 *
 *   Row 0: (0,0) Front Idle | (0,1) 3/4-R Run A | (0,2) 3/4-R Run B | (0,3) Front Sword Slash
 *   Row 1: (1,0) 3/4-R Idle | (1,1) 3/4-R Run C | (1,2) 3/4-R Run D | (1,3) 3/4-R Sword Slash
 *   Row 2: (2,0) Side-R Idle| (2,1) Side-R Run A| (2,2) Side-R Run B| (2,3) Side-R Sword Thrust
 *   Row 3: (3,0) Back Idle  | (3,1) Side-R SprintA| (3,2) Side-R SprintB| (3,3) 3/4-Back-R
 */
export function selectChibiFrameSpec(
  direction: SpriteDirection,
  animState: ChibiAnimState,
  gaitPhase: number,
  animTime: number,
  attackCombo: number,
  attackProgress: number,
): ChibiFrameSpec {
  // 4-step rhythmic cycle synced directly to real distance traveled (gaitPhase)
  const stepIdx = ((Math.floor((gaitPhase / (Math.PI * 2)) * 4) % 4) + 4) % 4;
  const breath = Math.sin(animTime * 3.1);
  const strideBounce = Math.abs(Math.sin(gaitPhase));

  let row = 0;
  let col = 0;
  let flipX = false;
  let bobPx = 0;
  let leanRad = 0;
  let stretchX = 1;
  let stretchY = 1;

  // Base breathing / stride motion polish
  if (animState === 'idle') {
    stretchY = 1 + breath * 0.016;
    stretchX = 1 - breath * 0.01;
  } else if (animState === 'walk' || animState === 'run') {
    const isRun = animState === 'run';
    bobPx = -strideBounce * (isRun ? 16 : 9);
    leanRad = isRun ? 0.05 : 0.025;
  } else if (animState === 'jump') {
    bobPx = -10;
    stretchX = 0.94;
    stretchY = 1.07;
  } else if (animState === 'fall') {
    bobPx = -4;
    stretchX = 1.03;
    stretchY = 0.97;
  } else if (animState === 'land') {
    bobPx = 6;
    stretchX = 1.09;
    stretchY = 0.91;
  } else if (animState === 'dash') {
    leanRad = 0.14;
    stretchX = 1.1;
    stretchY = 0.93;
  } else if (animState === 'attack') {
    const impact = attackProgress > 0.22 && attackProgress < 0.62 ? 1 : 0;
    stretchX = 1 + impact * 0.06;
    stretchY = 1 - impact * 0.03;
    bobPx = impact ? -5 : 2;
  }

  // Select exact sliced tileset frame per direction & action
  switch (direction) {
    case 'S': {
      if (animState === 'attack') {
        row = 0;
        col = 3;
        flipX = attackCombo === 2;
      } else if (animState === 'walk' || animState === 'run') {
        // Lively 4-step front-facing stride alternating left/right steps
        const seq: Array<[number, number, boolean]> = [
          [1, 0, false],
          [0, 1, false],
          [1, 0, true],
          [0, 1, true],
        ];
        [row, col, flipX] = seq[stepIdx];
        leanRad = stepIdx === 1 ? 0.04 : stepIdx === 3 ? -0.04 : 0;
      } else if (animState === 'dash') {
        row = 1;
        col = 2;
      } else if (animState === 'jump' || animState === 'fall') {
        row = 0;
        col = 2;
      } else {
        // Natural arms-down heroic standing stance (1,0) instead of wide A-pose!
        row = 1;
        col = 0;
      }
      break;
    }

    case 'SE':
    case 'SW': {
      flipX = direction === 'SW';
      if (animState === 'attack') {
        row = attackCombo === 2 ? 0 : 1;
        col = 3;
      } else if (animState === 'walk' || animState === 'run') {
        // Native 4-frame 3/4-right running cycle from rows 0 & 1!
        const seq: Array<[number, number]> = [
          [0, 1],
          [1, 1],
          [0, 2],
          [1, 2],
        ];
        [row, col] = seq[stepIdx];
      } else if (animState === 'dash') {
        row = 3;
        col = 2;
      } else if (animState === 'jump' || animState === 'fall') {
        row = 1;
        col = 2;
      } else {
        row = 1;
        col = 0;
      }
      break;
    }

    case 'E':
    case 'W': {
      flipX = direction === 'W';
      if (animState === 'attack') {
        row = attackCombo === 2 ? 1 : 2;
        col = 3;
      } else if (animState === 'walk' || animState === 'run') {
        // Native 4-frame strict side-profile running cycle from rows 2 & 3!
        const seq: Array<[number, number]> = [
          [2, 1],
          [3, 1],
          [2, 2],
          [3, 2],
        ];
        [row, col] = seq[stepIdx];
      } else if (animState === 'dash') {
        row = 3;
        col = 2;
      } else if (animState === 'jump' || animState === 'fall') {
        row = 3;
        col = 1;
      } else {
        row = 2;
        col = 0;
      }
      break;
    }

    case 'NE':
    case 'NW': {
      flipX = direction === 'NW';
      if (animState === 'attack') {
        row = 2;
        col = 3;
      } else if (animState === 'walk' || animState === 'run') {
        // Alternating back-3/4 cape stride showing gothic winged crest!
        const seq: Array<[number, number]> = [
          [3, 3],
          [3, 0],
          [3, 3],
          [3, 3],
        ];
        [row, col] = seq[stepIdx];
        leanRad = stepIdx === 0 ? 0.05 : stepIdx === 2 ? -0.04 : 0.02;
      } else if (animState === 'dash') {
        row = 3;
        col = 2;
      } else {
        row = 3;
        col = 3;
      }
      break;
    }

    case 'N': {
      if (animState === 'attack') {
        row = 2;
        col = 3;
        flipX = attackCombo === 2;
      } else if (animState === 'walk' || animState === 'run') {
        // 4-step rhythmic back run swaying left/right while keeping the crimson gothic crest center stage!
        const seq: Array<[number, number, boolean]> = [
          [3, 0, false],
          [3, 3, false],
          [3, 0, false],
          [3, 3, true],
        ];
        [row, col, flipX] = seq[stepIdx];
        leanRad = stepIdx === 1 ? 0.04 : stepIdx === 3 ? -0.04 : 0;
      } else if (animState === 'dash') {
        row = 3;
        col = 0;
        stretchX = 0.94;
        stretchY = 1.06;
      } else {
        row = 3;
        col = 0;
      }
      break;
    }
  }

  return { row, col, flipX, bobPx, leanRad, stretchX, stretchY };
}

// ============================================================================
// BROWSER RUNTIME TILESET LOADER & SLICER (slices generated sheets on the fly!)
// ============================================================================

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Slices a single sprite cell from a loaded tileset image, removes its flat white background
 * via border flood-fill, trims tight opaque bounds, and bottom-center grounds it onto a
 * uniform target canvas (`outSize x outSize`) so animations have zero jitter or floating.
 */
export function sliceCutoutSpriteCell(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  col: number,
  row: number,
  outSize = 384,
  options: FloodFillOptions & {
    insetPx?: number;
    baselineRatio?: number;
    fillHeightRatio?: number;
  } = {},
): HTMLCanvasElement {
  const rect = computeCellRect(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    cols,
    rows,
    col,
    row,
    options.insetPx ?? 4,
  );

  // 1. Extract raw cell pixels
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = rect.w;
  rawCanvas.height = rect.h;
  const rawCtx = rawCanvas.getContext('2d', { willReadFrequently: true })!;
  rawCtx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);

  const imgData = rawCtx.getImageData(0, 0, rect.w, rect.h);
  removeWhiteBackgroundFloodFill(imgData.data, rect.w, rect.h, options);
  rawCtx.putImageData(imgData, 0, 0);

  // 2. Auto-detect tight character bounds & bottom-center normalize onto output frame
  const bounds = computeOpaqueBounds(imgData.data, rect.w, rect.h);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outSize;
  outCanvas.height = outSize;
  const outCtx = outCanvas.getContext('2d')!;

  if (bounds.empty) return outCanvas;

  const targetMaxH = outSize * (options.fillHeightRatio ?? 0.8);
  const targetMaxW = outSize * 0.88;
  const scale = Math.min(targetMaxH / bounds.height, targetMaxW / bounds.width);
  const drawW = bounds.width * scale;
  const drawH = bounds.height * scale;
  const baselineY = outSize * (options.baselineRatio ?? 0.92);
  const dx = (outSize - drawW) * 0.5;
  const dy = baselineY - drawH;

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(
    rawCanvas,
    bounds.minX,
    bounds.minY,
    bounds.width,
    bounds.height,
    dx,
    dy,
    drawW,
    drawH,
  );

  return outCanvas;
}

/**
 * Slices a tileable quadrant from a tileset image and makes it 100% seamless via classic
 * offset-wrap diamond crossfade blending (zero edge seams AND zero mirror-kaleidoscope symmetry!).
 */
export function sliceSeamlessTile(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  col: number,
  row: number,
  outSize = 512,
  insetPx = 8,
): HTMLCanvasElement {
  const rect = computeCellRect(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    cols,
    rows,
    col,
    row,
    insetPx,
  );

  // 1. Draw the clean cropped tile at target size
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = outSize;
  srcCanvas.height = outSize;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = 'high';
  srcCtx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, outSize, outSize);
  const srcData = srcCtx.getImageData(0, 0, outSize, outSize).data;

  // 2. Offset-wrap crossfade: blend pixel (x,y) with half-shifted pixel ((x+half)%N, (y+half)%N)
  // using a smooth 2D raised-cosine edge weight so all 4 borders wrap seamlessly with zero symmetry!
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outSize;
  outCanvas.height = outSize;
  const outCtx = outCanvas.getContext('2d')!;
  const dstImg = outCtx.createImageData(outSize, outSize);
  const dst = dstImg.data;
  const half = outSize >> 1;

  for (let y = 0; y < outSize; y++) {
    const wy = Math.sin((y / outSize) * Math.PI);
    const wy2 = wy * wy;
    const sy = (y + half) % outSize;
    for (let x = 0; x < outSize; x++) {
      const wx = Math.sin((x / outSize) * Math.PI);
      const wA = wx * wx * wy2; // 1 in interior, smoothly 0 along all 4 edges!
      const sx = (x + half) % outSize;

      const idxA = (y * outSize + x) * 4;
      const idxB = (sy * outSize + sx) * 4;

      const wB = 1 - wA;
      dst[idxA] = Math.round(srcData[idxA] * wA + srcData[idxB] * wB);
      dst[idxA + 1] = Math.round(srcData[idxA + 1] * wA + srcData[idxB + 1] * wB);
      dst[idxA + 2] = Math.round(srcData[idxA + 2] * wA + srcData[idxB + 2] * wB);
      dst[idxA + 3] = 255;
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  return outCanvas;
}

/**
 * Generates a grayscale bump height canvas directly from a sliced albedo tile canvas
 * so 3D low-poly grass & stones catch directional sunlight with crisp painterly depth!
 */
export function deriveBumpCanvasFromAlbedo(albedo: HTMLCanvasElement): HTMLCanvasElement {
  const w = albedo.width;
  const h = albedo.height;
  const srcCtx = albedo.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d')!;
  const dst = outCtx.createImageData(w, h);

  for (let i = 0; i < src.data.length; i += 4) {
    const lum = Math.round(
      src.data[i] * 0.299 + src.data[i + 1] * 0.587 + src.data[i + 2] * 0.114,
    );
    // Boost micro-contrast around mid-gray
    const v = Math.max(0, Math.min(255, Math.round(128 + (lum - 128) * 1.45)));
    dst.data[i] = v;
    dst.data[i + 1] = v;
    dst.data[i + 2] = v;
    dst.data[i + 3] = 255;
  }

  outCtx.putImageData(dst, 0, 0);
  return out;
}
