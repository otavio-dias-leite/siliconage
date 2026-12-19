import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyItem,
  handItemTransform,
  handNeedsMirror,
  isHandItem,
  topDownHandItemTransform,
} from './HandItem';

const BASE = {
  direction: 'S' as const,
  animState: 'idle' as const,
  animPhase8: 0,
  animTime: 0,
  attackCombo: 0,
  attackProgress: -1,
  grip: [0.2, 0.82] as [number, number],
  drawScale: 0.54,
  baseRotOffset: 0.14,
};

test('espada é item de mão, armadura/sela/manto são equipamento', () => {
  assert.equal(classifyItem('gothic_sword'), 'hand-item');
  assert.equal(classifyItem('silicon_blade'), 'hand-item');
  assert.equal(classifyItem('forge_hammer'), 'hand-item');
  assert.equal(classifyItem('weapon.espada-gotica'), 'hand-item');
  assert.equal(classifyItem('hand-item.espada'), 'hand-item');
  assert.equal(classifyItem('gothic_plate'), 'equipment');
  assert.equal(classifyItem('saddle'), 'equipment');
  assert.equal(classifyItem('sela'), 'equipment');
  assert.equal(classifyItem('cape'), 'equipment');
  assert.ok(isHandItem('mead_mug'));
  assert.ok(!isHandItem('gothic_plate'));
});

test('grip do manifesto coloca o ponto de pegada exatamente na mão', () => {
  const t = handItemTransform(BASE);
  assert.equal(t.drawOffsetX, -0.2);
  assert.equal(t.drawOffsetY, -0.82);
  // Trocar o grip muda só o offset do sprite, não a posição da mão.
  const t2 = handItemTransform({ ...BASE, grip: [0.5, 0.5] });
  assert.equal(t2.x, t.x);
  assert.equal(t2.y, t.y);
  assert.equal(t2.drawOffsetX, -0.5);
});

test('item acompanha a mão nas 8 direções (posição/zOrder mudam)', () => {
  const front = handItemTransform(BASE);
  const back = handItemTransform({ ...BASE, direction: 'N' });
  const side = handItemTransform({ ...BASE, direction: 'E' });
  assert.equal(front.zOrder, 'front');
  assert.equal(back.zOrder, 'back', 'de costas o item vai atrás do corpo');
  assert.notEqual(side.x, front.x);
});

test('andar balança o item com a passada; ataque gira no arco da mão', () => {
  const stepA = handItemTransform({
    ...BASE,
    direction: 'E',
    animState: 'walk',
    animPhase8: 0,
  });
  const stepB = handItemTransform({
    ...BASE,
    direction: 'E',
    animState: 'walk',
    animPhase8: 2,
  });
  assert.notEqual(stepA.x, stepB.x, 'mão balança frente/trás ao andar');
  assert.notEqual(stepA.rot, stepB.rot);

  const windup = handItemTransform({
    ...BASE,
    animState: 'attack',
    attackCombo: 1,
    attackProgress: 0.22,
  });
  const cleave = handItemTransform({
    ...BASE,
    animState: 'attack',
    attackCombo: 1,
    attackProgress: 0.58,
  });
  assert.ok(windup.rot < 0, 'preparação puxa a espada para trás');
  assert.ok(cleave.rot > 1, 'golpe gira a espada no arco');
  assert.equal(cleave.zOrder, 'front');
});

test('gripAngle e baseRotOffset somam na rotação do item', () => {
  const plain = handItemTransform(BASE);
  const angled = handItemTransform({ ...BASE, gripAngle: 0.5 });
  assert.ok(Math.abs(angled.rot - plain.rot - 0.5) < 1e-9);
});

test('direções do oeste espelham a mão (canvas não é espelhado)', () => {
  assert.ok(handNeedsMirror('W'));
  assert.ok(handNeedsMirror('SW'));
  assert.ok(handNeedsMirror('NW'));
  assert.ok(!handNeedsMirror('E'));
  assert.ok(!handNeedsMirror('S'));
  const east = handItemTransform({ ...BASE, direction: 'E' });
  const west = handItemTransform({
    ...BASE,
    direction: 'W',
    mirroredHand: true,
  });
  assert.equal(west.x, -east.x);
  assert.ok(Math.abs(west.rot + east.rot) < 1e-9);
});

test('top-down: item na mão gira com o arco do ataque no plano', () => {
  const idle = topDownHandItemTransform({ ...BASE });
  const cleave = topDownHandItemTransform({
    ...BASE,
    animState: 'attack',
    attackCombo: 1,
    attackProgress: 0.58,
  });
  assert.ok(cleave.rot > idle.rot + 1);
  assert.equal(cleave.drawOffsetX, -0.2);
  assert.equal(cleave.zOrder, 'front');
});
