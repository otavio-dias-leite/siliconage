import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_LAYERS,
  baseMannequinFrameRef,
  isLayerEnabled,
  playerBaseFrameRef,
} from './PlayerLayers';
import { DIRECTIONS8 } from './Direction8';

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

test('frame da base: parado = meio, andando = passo/meio/passo/meio', () => {
  for (const dir of DIRECTIONS8) {
    assert.equal(playerBaseFrameRef(dir, 'idle', 0).col, 1, `${dir} idle`);
    assert.equal(playerBaseFrameRef(dir, 'attack', 0).col, 1, `${dir} attack`);
    assert.equal(playerBaseFrameRef(dir, 'walk', 0).col, 0, `${dir} passo`);
    assert.equal(playerBaseFrameRef(dir, 'walk', Math.PI / 2).col, 1, `${dir} meio`);
    assert.equal(playerBaseFrameRef(dir, 'walk', Math.PI).col, 2, `${dir} passo 2`);
    assert.equal(playerBaseFrameRef(dir, 'run', (3 * Math.PI) / 2).col, 1, `${dir} volta`);
  }
});

test('mapeamento direção -> linha/flip da sheet basemanequim (jogável)', () => {
  const expected: Record<string, [number, boolean]> = {
    S: [0, false], SE: [1, false], E: [2, false], NE: [3, false],
    N: [4, false], NW: [3, true], W: [2, true], SW: [1, true],
  };
  for (const dir of DIRECTIONS8) {
    const ref = playerBaseFrameRef(dir, 'idle', 0);
    assert.equal(ref.sheet, 'basemanequim');
    assert.equal(ref.row, expected[dir][0], `${dir} linha`);
    assert.equal(!!ref.flipX, expected[dir][1], `${dir} flip`);
  }
});

test('base sem nada usa os mesmos eixos, na sheet do manequim', () => {
  for (const dir of DIRECTIONS8) {
    const base = playerBaseFrameRef(dir, 'walk', Math.PI);
    const mannequin = baseMannequinFrameRef(dir, 'walk', Math.PI);
    assert.equal(mannequin.sheet, 'basemanequim');
    assert.deepEqual(
      [mannequin.col, mannequin.row, !!mannequin.flipX],
      [base.col, base.row, !!base.flipX],
    );
  }
});
