import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCellRect,
  computeOpaqueBounds,
  removeWhiteBackgroundFloodFill,
  selectChibiFrameSpec,
} from './TilesetSlicer';

test('computeCellRect slices 4x4 tileset grid accurately with optional inset', () => {
  const topLeft = computeCellRect(1024, 1024, 4, 4, 0, 0, 4);
  assert.deepEqual(topLeft, { x: 4, y: 4, w: 248, h: 248 });

  const bottomRight = computeCellRect(1024, 1024, 4, 4, 3, 3, 4);
  assert.deepEqual(bottomRight, { x: 772, y: 772, w: 248, h: 248 });
});

test('removeWhiteBackgroundFloodFill removes exterior white while preserving enclosed white eye highlights', () => {
  // 7x7 synthetic sprite: pure white border, dark ink ring at [1..5], white eye glint at (3,3)
  const w = 7;
  const h = 7;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const isRing =
        (x === 1 || x === 5) && y >= 1 && y <= 5 ||
        (y === 1 || y === 5) && x >= 1 && x <= 5;
      if (isRing) {
        rgba[o] = 20;
        rgba[o + 1] = 18;
        rgba[o + 2] = 24;
        rgba[o + 3] = 255;
      } else {
        // Both outside border AND interior (3,3) are pure white
        rgba[o] = 255;
        rgba[o + 1] = 255;
        rgba[o + 2] = 255;
        rgba[o + 3] = 255;
      }
    }
  }

  removeWhiteBackgroundFloodFill(rgba, w, h);

  // Exterior corner (0,0) must be transparent
  assert.equal(rgba[(0 * w + 0) * 4 + 3], 0);
  // Dark ink outline (1,1) must remain opaque
  assert.equal(rgba[(1 * w + 1) * 4 + 3], 255);
  // Enclosed interior white highlight (3,3) must remain 100% opaque!
  assert.equal(rgba[(3 * w + 3) * 4 + 3], 255);

  const bounds = computeOpaqueBounds(rgba, w, h);
  assert.equal(bounds.empty, false);
  assert.equal(bounds.minX, 1);
  assert.equal(bounds.minY, 1);
  assert.equal(bounds.maxX, 5);
  assert.equal(bounds.maxY, 5);
  assert.equal(bounds.width, 5);
  assert.equal(bounds.height, 5);
});

test('selectChibiFrameSpec maps all 8 directions and animations to valid 4x4 tileset cells', () => {
  const dirs = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
  const states = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'dash', 'attack'] as const;

  for (const dir of dirs) {
    for (const state of states) {
      const spec = selectChibiFrameSpec(dir, state, 1.8, 0.7, 1, 0.4);
      assert.ok(spec.row >= 0 && spec.row < 4, `row out of range for ${dir}/${state}`);
      assert.ok(spec.col >= 0 && spec.col < 4, `col out of range for ${dir}/${state}`);
    }
  }

  // Verify left/right horizontal mirroring symmetry
  const rightIdle = selectChibiFrameSpec('E', 'idle', 0, 0, 1, 0);
  const leftIdle = selectChibiFrameSpec('W', 'idle', 0, 0, 1, 0);
  assert.equal(rightIdle.row, leftIdle.row);
  assert.equal(rightIdle.col, leftIdle.col);
  assert.equal(rightIdle.flipX, false);
  assert.equal(leftIdle.flipX, true);

  // Verify back view showcases Row 3 Col 0 (gothic winged crest on crimson cape)
  const backIdle = selectChibiFrameSpec('N', 'idle', 0, 0, 1, 0);
  assert.equal(backIdle.row, 3);
  assert.equal(backIdle.col, 0);
});
