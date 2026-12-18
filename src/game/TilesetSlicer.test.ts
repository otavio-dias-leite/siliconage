import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCellRect,
  computeOpaqueBounds,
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

test('selectChibiFrameSpec maps all 8 directions and animations to valid 4x4 unarmored cells', () => {
  const dirs = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
  const states = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'dash', 'attack'] as const;

  for (const dir of dirs) {
    for (const state of states) {
      const spec = selectChibiFrameSpec(dir, state, 1.8, 0.7, 1, 0.4);
      assert.ok(spec.row >= 0 && spec.row < 4, `row out of range for ${dir}/${state}`);
      assert.ok(spec.col >= 0 && spec.col < 4, `col out of range for ${dir}/${state}`);
    }
  }

  const rightIdle = selectChibiFrameSpec('E', 'idle', 0, 0, 1, 0);
  const leftIdle = selectChibiFrameSpec('W', 'idle', 0, 0, 1, 0);
  assert.equal(rightIdle.row, leftIdle.row);
  assert.equal(rightIdle.col, leftIdle.col);
  assert.equal(rightIdle.flipX, false);
  assert.equal(leftIdle.flipX, true);
});

test('selectArmorLayerPlacement orders cape behind body on front views and over back on N/NE/NW', () => {
  assert.equal(selectArmorLayerPlacement('S').capeInFront, false);
  assert.equal(selectArmorLayerPlacement('E').capeInFront, false);
  assert.equal(selectArmorLayerPlacement('N').capeInFront, true);
  assert.equal(selectArmorLayerPlacement('NE').capeInFront, true);
  assert.equal(selectArmorLayerPlacement('NW').capeInFront, true);
});
