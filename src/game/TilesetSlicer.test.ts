import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCellRect,
  computeHandSocket,
  computeOpaqueBounds,
  removeBorderBleedFragments,
  removeWhiteBackgroundFloodFill,
  selectArmorLayerPlacement,
  selectChibiFrameSpec,
} from './TilesetSlicer';

test('computeCellRect slices 4x4 tileset grid accurately with optional inset', () => {
  const topLeft = computeCellRect(1024, 1024, 4, 4, 0, 0, 4);
  assert.deepEqual(topLeft, { x: 4, y: 4, w: 248, h: 248 });

  const bottomRight = computeCellRect(1024, 1024, 4, 4, 3, 3, 4);
  assert.deepEqual(bottomRight, { x: 772, y: 772, w: 248, h: 248 });
});

test('computeCellRect tiles non-divisible images exactly with no overlap or overflow', () => {
  const imgW = 1000;
  const cols = 3;
  let cursor = 0;
  for (let c = 0; c < cols; c++) {
    const r = computeCellRect(imgW, 100, cols, 1, c, 0, 0);
    assert.equal(r.x, cursor);
    cursor += r.w;
  }
  assert.equal(cursor, imgW);
});

test('removeBorderBleedFragments drops small border slivers but keeps the main sprite', () => {
  const w = 12;
  const h = 12;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const paint = (x: number, y: number) => {
    const o = (y * w + x) * 4;
    rgba[o] = 10;
    rgba[o + 1] = 10;
    rgba[o + 2] = 10;
    rgba[o + 3] = 255;
  };
  for (let y = 3; y <= 8; y++) for (let x = 3; x <= 8; x++) paint(x, y);
  paint(0, 5);
  paint(0, 6);

  removeBorderBleedFragments(rgba, w, h);

  assert.equal(rgba[(5 * w + 0) * 4 + 3], 0);
  assert.equal(rgba[(6 * w + 0) * 4 + 3], 0);
  assert.equal(rgba[(5 * w + 5) * 4 + 3], 255);
});

test('removeWhiteBackgroundFloodFill removes exterior white while preserving enclosed white eye highlights', () => {
  const w = 7;
  const h = 7;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const isRing =
        ((x === 1 || x === 5) && y >= 1 && y <= 5) ||
        ((y === 1 || y === 5) && x >= 1 && x <= 5);
      if (isRing) {
        rgba[o] = 20;
        rgba[o + 1] = 18;
        rgba[o + 2] = 24;
        rgba[o + 3] = 255;
      } else {
        rgba[o] = 255;
        rgba[o + 1] = 255;
        rgba[o + 2] = 255;
        rgba[o + 3] = 255;
      }
    }
  }

  removeWhiteBackgroundFloodFill(rgba, w, h);

  assert.equal(rgba[(0 * w + 0) * 4 + 3], 0);
  assert.equal(rgba[(1 * w + 1) * 4 + 3], 255);
  assert.equal(rgba[(3 * w + 3) * 4 + 3], 255);

  const bounds = computeOpaqueBounds(rgba, w, h);
  assert.equal(bounds.empty, false);
  assert.equal(bounds.minX, 1);
  assert.equal(bounds.minY, 1);
  assert.equal(bounds.maxX, 5);
  assert.equal(bounds.maxY, 5);
});

test('selectChibiFrameSpec maps all 8 faces x 8 walk animation phases cleanly across walk8 and base sheets', () => {
  const dirs = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
  const states = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'dash', 'attack'] as const;

  for (const dir of dirs) {
    for (const state of states) {
      for (let step = 0; step < 8; step++) {
        const gait = (step / 8) * Math.PI * 2;
        const spec = selectChibiFrameSpec(dir, state, gait, 0.7, 1, 0.4);
        assert.ok(spec.row >= 0 && spec.row < 4, `row out of range for ${dir}/${state}`);
        assert.ok(spec.col >= 0 && spec.col < 4, `col out of range for ${dir}/${state}`);
        assert.ok(spec.animPhase8 >= 0 && spec.animPhase8 < 8);
      }
    }
  }

  // Diagonal SE & Side E use the dedicated 8-dir walk sheet while mirrored W flips cleanly
  const walkSE = selectChibiFrameSpec('SE', 'walk', 1.2, 0.5, 0, -1);
  assert.equal(walkSE.sheet, 'walk8');
  assert.equal(walkSE.row, 1);
  assert.equal(walkSE.flipX, false);

  const walkW = selectChibiFrameSpec('W', 'walk', 1.2, 0.5, 0, -1);
  assert.equal(walkW.sheet, 'walk8');
  assert.equal(walkW.row, 2);
  assert.equal(walkW.flipX, true);
});

test('computeHandSocket locks items onto moving hand across all 8 faces and flips z-order when facing away', () => {
  const dirs = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
  for (const dir of dirs) {
    const idleSock = computeHandSocket(dir, 'idle', 0, 0.2, 0, -1);
    const atkSock = computeHandSocket(dir, 'attack', 2, 0.2, 1, 0.5);
    assert.ok(Number.isFinite(idleSock.x) && Number.isFinite(idleSock.y));
    assert.ok(Number.isFinite(atkSock.rot));
    assert.notEqual(idleSock.rot, atkSock.rot);
  }

  assert.equal(computeHandSocket('S', 'idle', 0, 0, 0, -1).zOrder, 'front');
  assert.equal(computeHandSocket('E', 'walk', 2, 0, 0, -1).zOrder, 'front');
  assert.equal(computeHandSocket('N', 'walk', 2, 0, 0, -1).zOrder, 'back');
});

test('selectArmorLayerPlacement orders cape behind body on front views and over back on N/NE/NW', () => {
  assert.equal(selectArmorLayerPlacement('S').capeInFront, false);
  assert.equal(selectArmorLayerPlacement('E').capeInFront, false);
  assert.equal(selectArmorLayerPlacement('N').capeInFront, true);
  assert.equal(selectArmorLayerPlacement('NE').capeInFront, true);
  assert.equal(selectArmorLayerPlacement('NW').capeInFront, true);
});
