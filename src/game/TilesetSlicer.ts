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
  bobPx: number;
  leanRad: number;
  stretchX: number;
  stretchY: number;
}

export interface ArmorLayerPlacement {
  /** Armor torso plate cell in Row 0 of armor_layer_tileset (cols 0..3) */
  plateCol: number;
  /** Cape cell in Row 1 of armor_layer_tileset (cols 0..3) */
  capeCol: number;
  /** Whether cape draws in front of the torso (back views N/NE/NW) vs behind the body */
  capeInFront: boolean;
  /** Horizontal offset (px in 512px composite space) for torso plate alignment */
  plateOffsetX: number;
  plateOffsetY: number;
  plateScaleX: number;
  plateScaleY: number;
  /** Cape anchor offset (px in 512px composite space) */
  capeOffsetX: number;
  capeOffsetY: number;
  capeScaleX: number;
  capeScaleY: number;
}

export interface FloodFillOptions {
  whiteThreshold?: number;
  maxChroma?: number;
  clearEnclosedWhite?: boolean;
  /** Optional vertical top crop ratio (0..1) to strip mannequin heads above collars in cape overlay cells */
  stripTopRatio?: number;
  /** Optional peach mannequin skin remover for isolated armor/cape overlays */
  stripMannequinSkin?: boolean;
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
  const stripTopRatio = options.stripTopRatio ?? 0;
  const stripMannequinSkin = options.stripMannequinSkin ?? false;

  const total = width * height;
  if (total === 0) return;

  // Optional top strip (e.g., mannequin head above cape collar in cape overlay sheet)
  if (stripTopRatio > 0) {
    const cutY = Math.floor(height * stripTopRatio);
    for (let y = 0; y < cutY; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        rgba[(rowOff + x) * 4 + 3] = 0;
      }
    }
  }

  const isBgPixel = (idx: number): boolean => {
    const o = idx * 4;
    if (rgba[o + 3] === 0) return true;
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
    rgba[idx * 4 + 3] = 0;

    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x + 1 < width) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y + 1 < height) enqueueIfBg(x, y + 1);
  }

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

  // Strip warm peach mannequin skin nubs in standalone armor/cape equipment overlays
  // (armor is cool dark gunmetal gray + brown leather + crimson cape, never warm bright peach!)
  if (stripMannequinSkin) {
    for (let idx = 0; idx < total; idx++) {
      const o = idx * 4;
      if (rgba[o + 3] === 0) continue;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const isWarmPeach =
        r >= 205 && g >= 158 && b >= 122 && r - b >= 34 && r - g >= 14 && g > b + 12;
      if (isWarmPeach) {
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

      if (lum > 185 && chroma < 38) {
        const factor = Math.max(0, Math.min(1, (240 - lum) / 55));
        rgba[o + 3] = Math.round(rgba[o + 3] * factor);
        rgba[o] = Math.round(r * 0.55);
        rgba[o + 1] = Math.round(g * 0.55);
        rgba[o + 2] = Math.round(b * 0.55);
      }
    }
  }
}

/**
 * Computes the tight non-transparent bounding box of a sliced sprite cell.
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
 * to our standardized, aligned 4x4 UNARMORED Chibi base sprite sheet (`chibi_base_unarmored`):
 *
 *   Row 0: (0,0) Front Idle  | (0,1) Front Walk 1 | (0,2) Front Walk 2 | (0,3) Front Combat Ready
 *   Row 1: (1,0) 3/4-R Idle  | (1,1) 3/4-R Run 1  | (1,2) 3/4-R Run 2  | (1,3) 3/4-R Lunge Strike
 *   Row 2: (2,0) Side-R Idle | (2,1) Side-R Run 1 | (2,2) Side-R Run 2 | (2,3) Side-R Forward Strike
 *   Row 3: (3,0) Back Idle   | (3,1) Back Walk 1  | (3,2) Back Walk 2  | (3,3) 3/4-Back-R
 */
export function selectChibiFrameSpec(
  direction: SpriteDirection,
  animState: ChibiAnimState,
  gaitPhase: number,
  animTime: number,
  attackCombo: number,
  attackProgress: number,
): ChibiFrameSpec {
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

  if (animState === 'idle') {
    stretchY = 1 + breath * 0.015;
    stretchX = 1 - breath * 0.008;
  } else if (animState === 'walk' || animState === 'run') {
    const isRun = animState === 'run';
    bobPx = -strideBounce * (isRun ? 15 : 8);
    leanRad = isRun ? 0.05 : 0.02;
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
    stretchX = 1.09;
    stretchY = 0.93;
  } else if (animState === 'attack') {
    const impact = attackProgress > 0.22 && attackProgress < 0.62 ? 1 : 0;
    stretchX = 1 + impact * 0.06;
    stretchY = 1 - impact * 0.03;
    bobPx = impact ? -5 : 2;
  }

  switch (direction) {
    case 'S': {
      if (animState === 'attack') {
        row = 0;
        col = 3;
        flipX = attackCombo === 2;
      } else if (animState === 'walk' || animState === 'run') {
        const seq: Array<[number, number, boolean]> = [
          [0, 1, false],
          [0, 0, false],
          [0, 1, true],
          [0, 0, false],
        ];
        [row, col, flipX] = seq[stepIdx];
      } else if (animState === 'dash') {
        row = 0;
        col = 2;
      } else if (animState === 'jump' || animState === 'fall') {
        row = 0;
        col = 3;
      } else {
        row = 0;
        col = 0;
      }
      break;
    }

    case 'SE':
    case 'SW': {
      flipX = direction === 'SW';
      if (animState === 'attack') {
        row = 1;
        col = 3;
      } else if (animState === 'walk' || animState === 'run') {
        const seq: Array<[number, number]> = [
          [1, 1],
          [1, 0],
          [1, 2],
          [1, 0],
        ];
        [row, col] = seq[stepIdx];
      } else if (animState === 'dash' || animState === 'jump' || animState === 'fall') {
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
        row = 2;
        col = 3;
      } else if (animState === 'walk' || animState === 'run') {
        const seq: Array<[number, number]> = [
          [2, 1],
          [2, 0],
          [2, 2],
          [2, 0],
        ];
        [row, col] = seq[stepIdx];
      } else if (animState === 'dash' || animState === 'jump' || animState === 'fall') {
        row = 2;
        col = 2;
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
        const seq: Array<[number, number]> = [
          [3, 3],
          [3, 1],
          [3, 3],
          [3, 2],
        ];
        [row, col] = seq[stepIdx];
      } else {
        row = 3;
        col = 3;
      }
      break;
    }

    case 'N': {
      if (animState === 'attack') {
        row = 3;
        col = 1;
        flipX = attackCombo === 2;
      } else if (animState === 'walk' || animState === 'run') {
        const seq: Array<[number, number]> = [
          [3, 1],
          [3, 0],
          [3, 2],
          [3, 0],
        ];
        [row, col] = seq[stepIdx];
      } else {
        row = 3;
        col = 0;
      }
      break;
    }
  }

  return { row, col, flipX, bobPx, leanRad, stretchX, stretchY };
}

/**
 * Pure alignment map linking every facing direction to the exact independent Armor Plate cell
 * and Cape Layer cell in `armor_layer_tileset` so all layers form ONE seamless unified figure!
 */
export function selectArmorLayerPlacement(direction: SpriteDirection): ArmorLayerPlacement {
  switch (direction) {
    case 'S':
      return {
        plateCol: 0,
        capeCol: 0,
        capeInFront: false,
        plateOffsetX: 0,
        plateOffsetY: -134,
        plateScaleX: 0.49,
        plateScaleY: 0.45,
        capeOffsetX: 0,
        capeOffsetY: -128,
        capeScaleX: 0.56,
        capeScaleY: 0.56,
      };
    case 'SE':
    case 'SW':
      return {
        plateCol: 1,
        capeCol: 0,
        capeInFront: false,
        plateOffsetX: 3,
        plateOffsetY: -134,
        plateScaleX: 0.48,
        plateScaleY: 0.45,
        capeOffsetX: -12,
        capeOffsetY: -128,
        capeScaleX: 0.54,
        capeScaleY: 0.56,
      };
    case 'E':
    case 'W':
      return {
        plateCol: 2,
        capeCol: 1,
        capeInFront: false,
        plateOffsetX: 2,
        plateOffsetY: -136,
        plateScaleX: 0.36,
        plateScaleY: 0.44,
        capeOffsetX: -48,
        capeOffsetY: -120,
        capeScaleX: 0.52,
        capeScaleY: 0.58,
      };
    case 'NE':
    case 'NW':
      return {
        plateCol: 3,
        capeCol: 3,
        capeInFront: true,
        plateOffsetX: 0,
        plateOffsetY: -136,
        plateScaleX: 0.46,
        plateScaleY: 0.44,
        capeOffsetX: -12,
        capeOffsetY: -120,
        capeScaleX: 0.54,
        capeScaleY: 0.6,
      };
    case 'N':
      return {
        plateCol: 3,
        capeCol: 2,
        capeInFront: true,
        plateOffsetX: 0,
        plateOffsetY: -136,
        plateScaleX: 0.49,
        plateScaleY: 0.45,
        capeOffsetX: 0,
        capeOffsetY: -122,
        capeScaleX: 0.58,
        capeScaleY: 0.6,
      };
  }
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
 * uniform target canvas (`outSize x outSize`).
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
    centerVertical?: boolean;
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

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = rect.w;
  rawCanvas.height = rect.h;
  const rawCtx = rawCanvas.getContext('2d', { willReadFrequently: true })!;
  rawCtx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);

  const imgData = rawCtx.getImageData(0, 0, rect.w, rect.h);
  removeWhiteBackgroundFloodFill(imgData.data, rect.w, rect.h, options);
  rawCtx.putImageData(imgData, 0, 0);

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
  const dx = (outSize - drawW) * 0.5;
  const dy = options.centerVertical
    ? (outSize - drawH) * 0.5
    : outSize * (options.baselineRatio ?? 0.92) - drawH;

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
 * offset-wrap diamond crossfade blending (zero edge seams AND zero mirror symmetry!).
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

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = outSize;
  srcCanvas.height = outSize;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = 'high';
  srcCtx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, outSize, outSize);
  const srcData = srcCtx.getImageData(0, 0, outSize, outSize).data;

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
      const wA = wx * wx * wy2;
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
 * Generates a grayscale bump height canvas directly from a sliced albedo tile canvas.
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
    const v = Math.max(0, Math.min(255, Math.round(128 + (lum - 128) * 1.45)));
    dst.data[i] = v;
    dst.data[i + 1] = v;
    dst.data[i + 2] = v;
    dst.data[i + 3] = 255;
  }

  outCtx.putImageData(dst, 0, 0);
  return out;
}
