import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_LAYERS,
  baseMannequinFrameRef,
  isLayerEnabled,
  playerBaseFrameRef,
} from './PlayerLayers';
import { DIRECTIONS8 } from './Direction8';
import { PLAYER_IDLE_COL } from './catalog/assets';

test('camadas: base e item de mão ligados, armadura/capa prontas e desligadas', () => {
  assert.deepEqual(
    PLAYER_LAYERS.map((l) => l.id),
    ['cape', 'hand-item-back', 'base', 'armor', 'hand-item-front'],
  );
  assert.ok(isLayerEnabled('base'));
  assert.equal(isLayerEnabled('hand-item-back'), false);
  assert.equal(isLayerEnabled('hand-item-front'), false);
  assert.ok(!isLayerEnabled('armor'));
  assert.ok(!isLayerEnabled('cape'));
});

test('frame da base: parado = neutro da direção, andando = ciclo 8 frames', () => {
  for (const dir of DIRECTIONS8) {
    assert.equal(playerBaseFrameRef(dir, 'idle', 0).col, PLAYER_IDLE_COL[dir], `${dir} idle`);
    assert.equal(playerBaseFrameRef(dir, 'attack', 0).col, PLAYER_IDLE_COL[dir], `${dir} attack`);
    for (let i = 0; i < 8; i++) {
      assert.equal(
        playerBaseFrameRef(dir, 'walk', (i * Math.PI) / 4 + 0.01).col, i, `${dir} frame ${i}`,
      );
    }
  }
});

test('mapeamento direção -> linha da sheet basehorizonte 8x8 (jogável)', () => {
  const expected: Record<string, number> = {
    S: 0, SE: 1, E: 2, NE: 3, N: 4, NW: 5, W: 6, SW: 7,
  };
  for (const dir of DIRECTIONS8) {
    const ref = playerBaseFrameRef(dir, 'idle', 0);
    assert.equal(ref.sheet, 'basehorizonte');
    assert.equal(ref.cols, 8);
    assert.equal(ref.rows, 8);
    assert.equal(ref.row, expected[dir], `${dir} linha`);
    assert.equal(!!ref.flipX, false, `${dir} sem flip`);
  }
});

test('base sem nada usa os mesmos eixos, na sheet do manequim', () => {
  for (const dir of DIRECTIONS8) {
    const base = playerBaseFrameRef(dir, 'walk', Math.PI);
    const mannequin = baseMannequinFrameRef(dir, 'walk', Math.PI);
    assert.equal(mannequin.sheet, 'basehorizonte');
    assert.deepEqual(
      [mannequin.col, mannequin.row, !!mannequin.flipX],
      [base.col, base.row, !!base.flipX],
    );
  }
});
