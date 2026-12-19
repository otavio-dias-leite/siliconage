import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OBJECTS, PLACED_OBJECTS, visibleSide, shouldFlip, walkSwing, clampCameraPitch, CAMERA_MAX_PITCH, playPoker, StorageBox } from './Objects';

test('só objetos: tipos e subtipos', () => {
  assert.equal(OBJECTS.player.subtype, 'player');
  assert.equal(OBJECTS.personagem.subtype, 'personagem');
  assert.ok(OBJECTS.personagem.quest);
  assert.ok(OBJECTS.criatura.drops?.length);
  assert.equal(OBJECTS.taverna.subtype, 'estabelecimento');
  assert.equal(OBJECTS.armazem.subtype, 'armazem');
  assert.equal(OBJECTS['mesa-baralho'].subtype, 'mesa-baralho');
  assert.equal(OBJECTS.espada.subtype, 'item');
  assert.equal(OBJECTS.sela.subtype, 'equipamento');
  assert.ok(OBJECTS.sela.requisito);
  for (const o of Object.values(OBJECTS)) {
    if (o.kind === 'vivo') {
      assert.ok(o.atributos && o.atributos.vida > 0 && o.atributos.habilidade && o.atributos.descricao);
    }
  }
  assert.ok(PLACED_OBJECTS.some((p) => p.layer === 'interior'));
  assert.ok(PLACED_OBJECTS.some((p) => p.layer === 'exterior'));
});

test('frente/verso e flip conforme observante', () => {
  assert.equal(visibleSide(0, 0), 'frente');
  assert.equal(visibleSide(0, Math.PI), 'verso');
  assert.equal(shouldFlip(0, 1), true);
  assert.equal(shouldFlip(0, -1), false);
});

test('andar flip+giro e câmera até 45 graus', () => {
  assert.notEqual(walkSwing(0.5).flip, walkSwing(-0.5).flip);
  assert.ok(Math.abs(walkSwing(1).giro) > 0);
  assert.equal(clampCameraPitch(2), CAMERA_MAX_PITCH);
});

test('poker e armazém', () => {
  let seed = 42;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const r = playPoker(rand);
  assert.equal(r.voce.cartas.length, 5);
  assert.equal(typeof r.venceu, 'boolean');
  const box = new StorageBox();
  box.guardar('Núcleo de Silício');
  assert.deepEqual(box.listar(), ['Núcleo de Silício']);
  assert.equal(box.retirar('Núcleo de Silício'), true);
  assert.equal(box.retirar('Núcleo de Silício'), false);
});
