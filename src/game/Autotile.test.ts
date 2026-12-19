import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autotileCell,
  autotileMask,
  AUTOTILE_N,
  AUTOTILE_E,
  AUTOTILE_S,
  AUTOTILE_W,
} from './Autotile';

test('autotile 3x3: cercado de vizinhos = centro', () => {
  const cell = autotileCell(AUTOTILE_N | AUTOTILE_E | AUTOTILE_S | AUTOTILE_W);
  assert.deepEqual(cell, { col: 1, row: 1, kind: 'center' });
});

test('autotile 3x3: sem vizinho ao norte = borda norte', () => {
  const cell = autotileCell(AUTOTILE_E | AUTOTILE_S | AUTOTILE_W);
  assert.deepEqual(cell, { col: 1, row: 0, kind: 'edge' });
});

test('autotile 3x3: sem vizinhos norte/oeste = canto noroeste', () => {
  const cell = autotileCell(AUTOTILE_E | AUTOTILE_S);
  assert.deepEqual(cell, { col: 0, row: 0, kind: 'corner' });
});

test('autotile 3x3: as 9 células são alcançáveis', () => {
  const seen = new Set<string>();
  for (let mask = 0; mask < 16; mask++) {
    const { col, row } = autotileCell(mask);
    seen.add(`${col},${row}`);
  }
  assert.equal(seen.size, 9);
});

test('autotileMask monta a máscara dos 4 vizinhos', () => {
  const mask = autotileMask((dx, dz) => dz === -1 || dx === 1);
  assert.equal(mask, AUTOTILE_N | AUTOTILE_E);
});
