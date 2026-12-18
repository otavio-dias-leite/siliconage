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

export interface CutoutOptions {
  insetPx?: number;
  whiteThreshold?: number;
  maxChroma?: number;
  clearEnclosedWhite?: boolean;
  stripTopRatio?: number;
  stripMannequinSkin?: boolean;
  baselineRatio?: number;
  centerVertical?: boolean;
  fillHeightRatio?: number;
}

export function computeCellRect(
  imgW: number,
  imgH: number,
  cols: number,
  rows: number,
  col: number,
  row: number,
  insetPx = 0,
): CellRect {
  const cellW = imgW / cols;
  const cellH = imgH / rows;
  // Round the cell EDGES (not position and size independently) so neighbouring cells
  // tile the image exactly: no drift, gaps, overlap or overflow on non-divisible sizes.
  const x0 = Math.round(col * cellW);
  const x1 = Math.round((col + 1) * cellW);
  const y0 = Math.round(row * cellH);
  const y1 = Math.round((row + 1) * cellH);
  // Never let the inset swallow the whole cell on tiny tiles.
  const insetX = Math.min(insetPx, Math.max(0, Math.floor((x1 - x0 - 1) / 2)));
  const insetY = Math.min(insetPx, Math.max(0, Math.floor((y1 - y0 - 1) / 2)));
  return {
    x: x0 + insetX,
    y: y0 + insetY,
    w: Math.max(1, x1 - x0 - insetX * 2),
    h: Math.max(1, y1 - y0 - insetY * 2),
  };
}

/**
 * Removes opaque fragments that touch the cell border and are much smaller than the main
 * sprite. These are slivers of the NEIGHBOURING sprite that bleed in at the cell edge.
 */
export function removeBorderBleedFragments(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  alphaMin = 24,
  keepRatio = 0.35,
): void {
  const total = w * h;
  const label = new Int32Array(total);
  const queue = new Int32Array(total);
  const areas: number[] = [0];
  const touchesBorder: boolean[] = [false];
  let largest = 0;

  for (let start = 0; start < total; start++) {
    if (label[start] !== 0 || rgba[start * 4 + 3] < alphaMin) continue;
    const id = areas.length;
    let head = 0;
    let tail = 0;
    let area = 0;
    let border = false;
    label[start] = id;
    queue[tail++] = start;
    while (head < tail) {
      const cur = queue[head++];
      area++;
      const cx = cur % w;
      const cy = (cur - cx) / w;
      if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) border = true;
      if (cx > 0 && label[cur - 1] === 0 && rgba[(cur - 1) * 4 + 3] >= alphaMin) {
        label[cur - 1] = id;
        queue[tail++] = cur - 1;
      }
      if (cx < w - 1 && label[cur + 1] === 0 && rgba[(cur + 1) * 4 + 3] >= alphaMin) {
        label[cur + 1] = id;
        queue[tail++] = cur + 1;
      }
      if (cy > 0 && label[cur - w] === 0 && rgba[(cur - w) * 4 + 3] >= alphaMin) {
        label[cur - w] = id;
        queue[tail++] = cur - w;
      }
      if (cy < h - 1 && label[cur + w] === 0 && rgba[(cur + w) * 4 + 3] >= alphaMin) {
        label[cur + w] = id;
        queue[tail++] = cur + w;
      }
    }
    areas.push(area);
    touchesBorder.push(border);
    if (area > largest) largest = area;
  }

  if (areas.length <= 2) return;
  const drop = new Uint8Array(areas.length);
  let any = false;
  for (let id = 1; id < areas.length; id++) {
    if (touchesBorder[id] && areas[id] < largest * keepRatio) {
      drop[id] = 1;
      any = true;
    }
  }
  if (!any) return;
  for (let i = 0; i < total; i++) {
    if (label[i] !== 0 && drop[label[i]]) rgba[i * 4 + 3] = 0;
  }
}

export function removeWhiteBackgroundFloodFill(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  whiteThreshold = 234,
  maxChroma = 28,
): void {
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBgLike = (idx: number): boolean => {
    const o = idx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    return lum >= whiteThreshold && maxC - minC <= maxChroma;
  };

  const enqueue = (idx: number) => {
    if (visited[idx]) return;
    if (!isBgLike(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x++) {
    enqueue(x);
    enqueue((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    enqueue(y * w);
    enqueue(y * w + (w - 1));
  }

  while (head < tail) {
    const cur = queue[head++];
    rgba[cur * 4 + 3] = 0;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    if (cx > 0) enqueue(cur - 1);
    if (cx < w - 1) enqueue(cur + 1);
    if (cy > 0) enqueue(cur - w);
    if (cy < h - 1) enqueue(cur + w);
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      if (rgba[o + 3] === 0) continue;
      if (
        rgba[(idx - 1) * 4 + 3] === 0 ||
        rgba[(idx + 1) * 4 + 3] === 0 ||
        rgba[(idx - w) * 4 + 3] === 0 ||
        rgba[(idx + w) * 4 + 3] === 0
      ) {
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = (r * 77 + g * 150 + b * 29) >> 8;
        if (lum >= whiteThreshold - 26 && maxC - minC <= maxChroma + 14) {
          rgba[o + 3] = 0;
        }
      }
    }
  }
}

export function clearEnclosedWhitePixels(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  whiteThreshold = 236,
  maxChroma = 24,
): void {
  const total = w * h;
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    if (rgba[o + 3] === 0) continue;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    if (lum >= whiteThreshold && maxC - minC <= maxChroma) {
      rgba[o + 3] = 0;
    }
  }
}

export function stripMannequinSkinPixels(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
): void {
  const total = w * h;
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    if (rgba[o + 3] === 0) continue;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const isPeachSkin =
      r >= 200 && g >= 145 && g <= 228 && b >= 115 && b <= 212 && r - b >= 18 && r > g;
    if (isPeachSkin) {
      rgba[o + 3] = 0;
    }
  }
}

export function computeOpaqueBounds(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  alphaMin = 24,
): OpaqueBounds {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] >= alphaMin) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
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

export interface ChibiFrameSpec {
  /** Which 4x4 sprite sheet to pull from: 'walk8' has S/SE/E/NE 4-frame strides; 'base' has N/idle/attack */
  sheet: 'walk8' | 'base';
  row: number;
  col: number;
  /** 8-step animation sub-phase (0..7) for smooth 8-frame strides across all 8 directions */
  animPhase8: number;
  flipX: boolean;
  bobPx: number;
  leanRad: number;
  stretchX: number;
  stretchY: number;
}

/**
 * Pure deterministic 8-FACE × 8-ANIMATION-PHASE sprite selector!
 * Uses ALL 8 TRUE DIRECTIONS (`S, SE, E, NE, N, NW, W, SW`):
 *  - `S`  -> `walk8` Row 0 (4 front walk frames) & `base` Row 0 (idle/attack)
 *  - `SE` -> `walk8` Row 1 (4 front-diagonal walk frames)
 *  - `SW` -> `walk8` Row 1 mirrored (`flipX: true`)
 *  - `E`  -> `walk8` Row 2 (4 pure side-profile walk frames)
 *  - `W`  -> `walk8` Row 2 mirrored (`flipX: true`)
 *  - `NE` -> `walk8` Row 3 (4 back-diagonal walk frames)
 *  - `NW` -> `walk8` Row 3 mirrored (`flipX: true`)
 *  - `N`  -> `base`  Row 3 (4 full back frames)
 */
export function selectChibiFrameSpec(
  direction: SpriteDirection,
  animState: ChibiAnimState,
  gaitPhase: number,
  animTime: number,
  attackCombo: number,
  attackProgress: number,
): ChibiFrameSpec {
  const flipX = direction === 'W' || direction === 'SW' || direction === 'NW';
  const normPhase = ((gaitPhase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  // 8 distinct gait sub-phases per full stride cycle (0..7)!
  const animPhase8 = Math.floor((normPhase / (Math.PI * 2)) * 8) % 8;
  // Map 8 sub-phases smoothly onto the 4 drawn stride keyframes + micro-stride bob!
  const strideCol = Math.floor(animPhase8 / 2) % 4;
  const subHalf = animPhase8 % 2;

  let sheet: 'walk8' | 'base' = 'walk8';
  let row = 0;
  let col = 0;
  let bobPx = 0;
  let leanRad = 0;
  let stretchX = 1;
  let stretchY = 1;

  if (direction === 'S') {
    sheet = animState === 'idle' ? 'base' : 'walk8';
    row = 0;
  } else if (direction === 'SE' || direction === 'SW') {
    sheet = 'walk8';
    row = 1;
  } else if (direction === 'E' || direction === 'W') {
    sheet = 'walk8';
    row = 2;
  } else if (direction === 'NE' || direction === 'NW') {
    sheet = 'walk8';
    row = 3;
  } else {
    // Full Back (`N`)
    sheet = 'base';
    row = 3;
  }

  if (animState === 'idle') {
    const breathPhase8 = Math.floor((animTime * 2.8) % 8);
    col = sheet === 'base' && direction === 'S' ? (breathPhase8 === 4 ? 1 : 0) : 0;
    bobPx = Math.sin(animTime * 3.1) * 2.5;
    stretchX = 1 + Math.sin(animTime * 3.1) * 0.012;
    stretchY = 1 - Math.sin(animTime * 3.1) * 0.012;
    return { sheet, row, col, animPhase8: breathPhase8, flipX, bobPx, leanRad, stretchX, stretchY };
  }

  if (animState === 'walk') {
    col = strideCol;
    bobPx = -Math.abs(Math.sin(normPhase)) * 7.5 - subHalf * 1.4;
    leanRad = direction === 'E' || direction === 'W' ? 0.045 : 0.025;
    stretchY = 1 + (subHalf === 1 ? 0.025 : -0.015);
    stretchX = 1 - (subHalf === 1 ? 0.02 : -0.015);
  } else if (animState === 'run') {
    col = strideCol;
    bobPx = -Math.abs(Math.sin(normPhase)) * 12.0 - subHalf * 2.0;
    leanRad = direction === 'E' || direction === 'W' ? 0.12 : 0.065;
    stretchX = 1.04;
    stretchY = 0.96;
  } else if (animState === 'dash') {
    col = 1;
    bobPx = -8;
    leanRad = 0.22;
    stretchX = 1.12;
    stretchY = 0.9;
  } else if (animState === 'jump') {
    col = 1;
    bobPx = -10;
    stretchX = 0.92;
    stretchY = 1.08;
  } else if (animState === 'fall') {
    col = 3;
    bobPx = -4;
    stretchX = 0.96;
    stretchY = 1.04;
  } else if (animState === 'land') {
    col = 0;
    bobPx = 5;
    stretchX = 1.1;
    stretchY = 0.9;
  } else if (animState === 'attack') {
    col = attackProgress < 0.3 ? 1 : 2;
    leanRad = attackCombo === 3 ? 0.16 : 0.1;
    bobPx = attackProgress < 0.5 ? -5 : 2;
    stretchX = 1.07;
    stretchY = 0.95;
  }

  return { sheet, row, col, animPhase8, flipX, bobPx, leanRad, stretchX, stretchY };
}

export interface HandSocketTransform {
  /** Local pixel X in the 512px Chibi composite space (before flipX mirroring!) */
  x: number;
  /** Local pixel Y relative to bottom-center feet pivot (negative = up) */
  y: number;
  /** Hand wrist angle in radians */
  rot: number;
  /** Whether the held item renders in front of or behind the character body */
  zOrder: 'front' | 'back';
  /** Subtle foreshortening scale for side/diagonal views */
  scale: number;
}

/**
 * 100% SYNCHRONIZED HAND-SOCKET KINEMATICS FOR ALL 8 FACES × 8 ANIMATION PHASES!
 * Computes the EXACT pixel coordinate `(x, y)` of the character's right hand across every
 * direction (`S, SE, E, NE, N, NW, W, SW`) and every animation sub-frame (0..7), so ANY
 * equipped sword, hammer, staff, tavern mug, or potion stays glued directly to the hand!
 */
export function computeHandSocket(
  direction: SpriteDirection,
  animState: ChibiAnimState,
  animPhase8: number,
  animTime: number,
  attackCombo: number,
  attackProgress: number,
): HandSocketTransform {
  const isMoving = animState === 'walk' || animState === 'run' || animState === 'dash';
  const isAttack = animState === 'attack' && attackProgress >= 0;
  // Arm swing cycle synchronized 1:1 with the 8 gait sub-phases!
  const swingAnglePhase = (animPhase8 / 8) * Math.PI * 2;
  const armSwing = isMoving ? Math.sin(swingAnglePhase) : Math.sin(animTime * 3.1) * 0.12;
  const runAmp = animState === 'run' || animState === 'dash' ? 1.45 : 1.0;

  // Base hand pixel coordinates calibrated directly to `chibi_8dir_walk_sheet` drawn hands!
  // (Remember: W, SW, NW mirror horizontally via canvas `scale(-1, 1)`, so local +X always
  // points to the character's forward/visible right hand!)
  let x = 58;
  let y = -112;
  let rot = 0.08;
  let zOrder: 'front' | 'back' = 'front';
  let scale = 1.0;

  if (direction === 'S') {
    // Front view: right hand sits cleanly at +60, -112, swinging slightly up/down with stride
    x = 60 + armSwing * 5 * runAmp;
    y = -112 - Math.abs(armSwing) * 7 * runAmp;
    rot = 0.1 + armSwing * 0.16 * runAmp;
    zOrder = 'front';
  } else if (direction === 'SE' || direction === 'SW') {
    // 3/4 Front-Diagonal: visible hand swings forward/back diagonally across hip!
    x = 50 + armSwing * 16 * runAmp;
    y = -110 - Math.max(0, armSwing) * 8 * runAmp;
    rot = 0.12 + armSwing * 0.24 * runAmp;
    zOrder = 'front';
  } else if (direction === 'E' || direction === 'W') {
    // Pure Side Profile: arm swings full pendulum front-to-back right across the torso!
    x = 18 + armSwing * 28 * runAmp;
    y = -110 - Math.abs(armSwing) * 6 * runAmp;
    rot = 0.14 + armSwing * 0.34 * runAmp;
    zOrder = 'front';
    scale = 0.98;
  } else if (direction === 'NE' || direction === 'NW') {
    // 3/4 Back-Diagonal: hand extends out on the far/side edge, tucking cleanly behind cape/shoulder
    x = 52 + armSwing * 14 * runAmp;
    y = -114 - Math.max(0, armSwing) * 7 * runAmp;
    rot = 0.06 + armSwing * 0.22 * runAmp;
    zOrder = 'back';
    scale = 0.94;
  } else {
    // Full Back (`N`): hand extends cleanly at right side behind torso
    x = 58 + armSwing * 6 * runAmp;
    y = -116 - Math.abs(armSwing) * 6 * runAmp;
    rot = 0.12 + armSwing * 0.15 * runAmp;
    zOrder = 'back';
    scale = 0.94;
  }

  if (animState === 'jump' || animState === 'fall') {
    y -= 10;
    rot -= 0.25;
  }

  if (isAttack) {
    const p = attackProgress;
    // Explosive synced hand + weapon cleave arc!
    const swing =
      p < 0.22
        ? -1.25 * (p / 0.22)
        : p < 0.58
          ? -1.25 + 2.85 * ((p - 0.22) / 0.36)
          : 1.6 - 0.55 * ((p - 0.58) / 0.42);
    const dirSign = attackCombo === 2 ? -0.88 : 1.0;
    rot = swing * dirSign;
    x += 22 * Math.sin(Math.min(1, p * 1.35) * Math.PI);
    y -= 14 * Math.sin(p * Math.PI);
    zOrder = 'front';
  }

  return { x, y, rot, zOrder, scale };
}

export interface ArmorLayerPlacement {
  plateCol: number;
  capeCol: number;
  capeInFront: boolean;
  plateOffsetX: number;
  plateOffsetY: number;
  plateScaleX: number;
  plateScaleY: number;
  capeOffsetX: number;
  capeOffsetY: number;
  capeScaleX: number;
  capeScaleY: number;
}

export function selectArmorLayerPlacement(direction: SpriteDirection): ArmorLayerPlacement {
  if (direction === 'S') {
    return {
      plateCol: 0,
      capeCol: 0,
      capeInFront: false,
      plateOffsetX: 0,
      plateOffsetY: -134,
      plateScaleX: 0.46,
      plateScaleY: 0.45,
      capeOffsetX: 0,
      capeOffsetY: -148,
      capeScaleX: 0.54,
      capeScaleY: 0.54,
    };
  }
  if (direction === 'SE' || direction === 'SW') {
    return {
      plateCol: 1,
      capeCol: 0,
      capeInFront: false,
      plateOffsetX: 4,
      plateOffsetY: -132,
      plateScaleX: 0.45,
      plateScaleY: 0.44,
      capeOffsetX: -12,
      capeOffsetY: -148,
      capeScaleX: 0.52,
      capeScaleY: 0.53,
    };
  }
  if (direction === 'E' || direction === 'W') {
    return {
      plateCol: 2,
      capeCol: 1,
      capeInFront: false,
      plateOffsetX: 2,
      plateOffsetY: -132,
      plateScaleX: 0.42,
      plateScaleY: 0.44,
      capeOffsetX: -34,
      capeOffsetY: -144,
      capeScaleX: 0.52,
      capeScaleY: 0.52,
    };
  }
  if (direction === 'NE' || direction === 'NW') {
    return {
      plateCol: 3,
      capeCol: 3,
      capeInFront: true,
      plateOffsetX: 0,
      plateOffsetY: -134,
      plateScaleX: 0.44,
      plateScaleY: 0.44,
      capeOffsetX: -4,
      capeOffsetY: -152,
      capeScaleX: 0.58,
      capeScaleY: 0.58,
    };
  }
  return {
    plateCol: 3,
    capeCol: 2,
    capeInFront: true,
    plateOffsetX: 0,
    plateOffsetY: -134,
    plateScaleX: 0.46,
    plateScaleY: 0.45,
    capeOffsetX: 0,
    capeOffsetY: -152,
    capeScaleX: 0.58,
    capeScaleY: 0.58,
  };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export function sliceCutoutSpriteCell(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  col: number,
  row: number,
  outSize: number,
  options: CutoutOptions = {},
): HTMLCanvasElement {
  const {
    insetPx = 4,
    whiteThreshold = 234,
    maxChroma = 28,
    clearEnclosedWhite = false,
    stripTopRatio = 0,
    stripMannequinSkin = false,
    baselineRatio = 0.93,
    centerVertical = false,
    fillHeightRatio = 0.82,
  } = options;

  const rect = computeCellRect(img.naturalWidth, img.naturalHeight, cols, rows, col, row, insetPx);
  const work = document.createElement('canvas');
  work.width = rect.w;
  work.height = rect.h;
  const wctx = work.getContext('2d', { willReadFrequently: true })!;
  wctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);

  const imgData = wctx.getImageData(0, 0, rect.w, rect.h);
  if (stripTopRatio > 0) {
    const cutY = Math.min(rect.h, Math.floor(rect.h * stripTopRatio));
    for (let y = 0; y < cutY; y++) {
      for (let x = 0; x < rect.w; x++) {
        imgData.data[(y * rect.w + x) * 4 + 3] = 0;
      }
    }
  }
  removeWhiteBackgroundFloodFill(imgData.data, rect.w, rect.h, whiteThreshold, maxChroma);
  if (clearEnclosedWhite) {
    clearEnclosedWhitePixels(imgData.data, rect.w, rect.h, whiteThreshold, maxChroma);
  }
  if (stripMannequinSkin) {
    stripMannequinSkinPixels(imgData.data, rect.w, rect.h);
  }
  removeBorderBleedFragments(imgData.data, rect.w, rect.h);
  wctx.putImageData(imgData, 0, 0);

  const bounds = computeOpaqueBounds(imgData.data, rect.w, rect.h);
  const out = document.createElement('canvas');
  out.width = outSize;
  out.height = outSize;
  if (bounds.empty) return out;

  const octx = out.getContext('2d')!;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';

  const maxDrawH = outSize * fillHeightRatio;
  const maxDrawW = outSize * 0.88;
  const scale = Math.min(maxDrawH / bounds.height, maxDrawW / bounds.width);
  const drawW = bounds.width * scale;
  const drawH = bounds.height * scale;
  const dstX = (outSize - drawW) * 0.5;
  const dstY = centerVertical
    ? (outSize - drawH) * 0.5
    : outSize * baselineRatio - drawH;

  octx.drawImage(
    work,
    bounds.minX,
    bounds.minY,
    bounds.width,
    bounds.height,
    dstX,
    dstY,
    drawW,
    drawH,
  );
  return out;
}

export function sliceSeamlessTile(
  img: HTMLImageElement,
  cols: number,
  rows: number,
  col: number,
  row: number,
  outSize = 512,
  insetPx = 10,
): HTMLCanvasElement {
  const rect = computeCellRect(img.naturalWidth, img.naturalHeight, cols, rows, col, row, insetPx);
  const raw = document.createElement('canvas');
  raw.width = outSize;
  raw.height = outSize;
  const rctx = raw.getContext('2d')!;
  rctx.imageSmoothingEnabled = true;
  rctx.imageSmoothingQuality = 'high';
  // Centre-crop to a square so non-square cells are not stretched into the tile.
  const side = Math.min(rect.w, rect.h);
  const srcX = rect.x + (rect.w - side) / 2;
  const srcY = rect.y + (rect.h - side) / 2;
  rctx.drawImage(img, srcX, srcY, side, side, 0, 0, outSize, outSize);

  const out = document.createElement('canvas');
  out.width = outSize;
  out.height = outSize;
  const octx = out.getContext('2d')!;
  const half = outSize >> 1;

  octx.drawImage(raw, 0, 0, half, half, half, half, half, half);
  octx.drawImage(raw, half, 0, half, half, 0, half, half, half);
  octx.drawImage(raw, 0, half, half, half, half, 0, half, half);
  octx.drawImage(raw, half, half, half, half, 0, 0, half, half);

  const patch = document.createElement('canvas');
  patch.width = outSize;
  patch.height = outSize;
  const pctx = patch.getContext('2d')!;
  pctx.drawImage(raw, 0, 0);

  const mask = document.createElement('canvas');
  mask.width = outSize;
  mask.height = outSize;
  const mctx = mask.getContext('2d')!;
  const rad = mctx.createRadialGradient(half, half, outSize * 0.14, half, half, outSize * 0.49);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.6, 'rgba(255,255,255,0.88)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  mctx.fillStyle = rad;
  mctx.fillRect(0, 0, outSize, outSize);

  pctx.globalCompositeOperation = 'destination-in';
  pctx.drawImage(mask, 0, 0);

  octx.drawImage(patch, 0, 0);
  return out;
}

export function deriveBumpCanvasFromAlbedo(albedo: HTMLCanvasElement): HTMLCanvasElement {
  const w = albedo.width;
  const h = albedo.height;
  const srcCtx = albedo.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;
  const out = bctx.createImageData(w, h);
  const dst = out.data;

  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const lum = (src[o] * 77 + src[o + 1] * 150 + src[o + 2] * 29) >> 8;
    const val = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.45 + 128)));
    dst[o] = val;
    dst[o + 1] = val;
    dst[o + 2] = val;
    dst[o + 3] = 255;
  }
  bctx.putImageData(out, 0, 0);
  return bump;
}
