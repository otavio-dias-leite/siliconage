import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENT_TYPES, ELEMENTS, elementMultiplier, elementalVariant } from './elements';
import { HORSE, SADDLE, deathDrops, innateQuestFor, isHostileTo, makeTree, nextCreatureState } from './entities';
import { canMount, commandMount, dismount, mount } from './mount';
import { GroundGrid, canWalkBetween, enterEstablishment, exitEstablishment, ESTABLISHMENTS, levelKind } from './worldGrid';
import { applyCreativeCommand, emptyCreativeState } from './adminCreative';
import { createNewPlayer, ageScale } from './schools';

test('10 tipos elementais com peculiaridades e vantagens', () => {
  assert.equal(ELEMENT_TYPES.length, 10);
  for (const t of ELEMENT_TYPES) assert.ok(ELEMENTS[t].perk.length > 0);
  assert.equal(elementMultiplier('fogo', 'planta'), 1.5);
  assert.equal(elementMultiplier('agua', 'fogo'), 1.5);
  assert.equal(elementMultiplier('terra', 'terra'), 1);
  const variant = elementalVariant({ id: 'slime', name: 'Slime', element: 'agua' as const, description: 'Gosma.', spriteKey: 'x' }, 'fogo');
  assert.equal(variant.id, 'slime_fogo');
  assert.match(variant.name, /Fogo/);
});

test('sela no cavalo permite montar e comandar; sem sela, não', () => {
  const bare = { ...HORSE };
  assert.equal(canMount(bare, [SADDLE]), false);
  assert.throws(() => mount('p1', bare, [SADDLE]), /sela/);
  const saddled = { ...HORSE, equippedEquipmentIds: [SADDLE.id] };
  assert.equal(canMount(saddled, [SADDLE]), true);
  let state = mount('p1', saddled, [SADDLE]);
  state = commandMount(state, 1, 0, true);
  assert.ok(state.speed > 8);
  assert.equal(dismount(state).riderId, null);
});

test('vivos: drops = equipados + bolso; relacionamentos e hostilidade', () => {
  const living = { ...HORSE, equippedItemId: 'espada', equippedEquipmentIds: ['sela_couro'], pocket: ['carne', 'ouro'],
    relationships: [{ targetId: 'a', kind: 'inimigo' as const, affinity: -80 },
      { targetId: 'b', kind: 'contratado' as const, contractedFor: 'amigo' as const, affinity: 10 }] };
  assert.deepEqual(deathDrops(living), ['espada', 'sela_couro', 'carne', 'ouro']);
  assert.equal(isHostileTo(living, 'a'), true);
  assert.equal(isHostileTo(living, 'b'), false);
  assert.equal(isHostileTo(living, 'desconhecido'), false);
});

test('quests inatas: mercenário pago protege; ferreiro dá armas', () => {
  assert.equal(innateQuestFor('mercenario', null).trigger, 'pagar');
  assert.match(innateQuestFor('lojista', 'ferreiro').reward, /Arma/);
});

test('criatura IA simples e árvore viva', () => {
  assert.equal(nextCreatureState(HORSE, { hungry: true, threatened: false, preyNearby: false, grassNearby: true }), 'pastando');
  assert.equal(nextCreatureState(HORSE, { hungry: true, threatened: true, preyNearby: true, grassNearby: true }), 'fugindo');
  const tree = makeTree('fogo', 'arvore1');
  assert.ok(tree.stats.vida > 0);
  assert.ok(tree.craftDrops.includes('madeira'));
});

test('chão 4x4 em níveis: praia 0, plano 1, planalto 2-10', () => {
  assert.equal(levelKind(0), 'praia');
  assert.equal(levelKind(1), 'plano');
  assert.equal(levelKind(7), 'planalto');
  const grid = GroundGrid.generate(6);
  assert.equal(grid.get(6, 0).level, 0);
  assert.ok(grid.get(0, 0).level >= 2 && grid.get(0, 0).level <= 10);
  assert.equal(canWalkBetween({ gx: 0, gz: 0, level: 1, element: 'terra' }, { gx: 1, gz: 0, level: 3, element: 'terra' }), false);
  assert.equal(canWalkBetween({ gx: 0, gz: 0, level: 1, element: 'terra' }, { gx: 1, gz: 0, level: 2, element: 'terra' }), true);
});

test('estabelecimento teleporta para interior e volta', () => {
  const train = ESTABLISHMENTS.find((e) => e.id === 'trem_pradaria')!;
  assert.equal(enterEstablishment(train).location, 'train_meadow');
  assert.equal(exitEstablishment(train).location, 'overworld');
});

test('admin criativo: chão, criatura, árvore, gerador, edição', () => {
  let s = emptyCreativeState();
  s = applyCreativeCommand(s, { type: 'setGround', gx: 2, gz: 3, level: 5, element: 'fogo' });
  s = applyCreativeCommand(s, { type: 'addCreature', species: 'cavalo', element: 'terra', id: 'c1' });
  s = applyCreativeCommand(s, { type: 'addTree', element: 'luz', id: 't1' });
  s = applyCreativeCommand(s, { type: 'addSpawner', spawner: { id: 'sp1', species: 'slime', gx: 1, gz: 1, intervalSec: 30, maxAlive: 5, element: 'agua' } });
  s = applyCreativeCommand(s, { type: 'editCreature', id: 'c1', vida: 99, name: 'Relâmpago' });
  assert.equal(s.ground[0].level, 5);
  assert.equal(s.creatures.length, 2);
  assert.equal(s.creatures[0].stats.vida, 99);
  assert.equal(s.spawners.length, 1);
  s = applyCreativeCommand(s, { type: 'removeCreature', id: 't1' });
  assert.equal(s.creatures.length, 1);
});

test('player nasce infantil na escola com itens da especialização', () => {
  const p = createNewPlayer({
    name: 'Otv', ownerUid: 'u1', characterId: 'char1',
    skinTone: '#f1c27d', eyeColor: '#2563eb', hairTone: 'obsidian',
    school: 'guerreiros', facultyId: 'lamina', specializationId: 'cavaleiro',
  });
  assert.equal(p.age, 'infantil');
  assert.ok(ageScale(p.age) < 1);
  assert.equal(p.equippedItemId, 'espada_treino');
  assert.ok(p.equippedEquipmentIds.includes('sela_couro'));
  assert.throws(() => createNewPlayer({
    name: 'X', ownerUid: 'u', characterId: 'c', skinTone: '#fff', eyeColor: '#000', hairTone: 'ash',
    school: 'magos', facultyId: 'lamina', specializationId: 'cavaleiro',
  }));
});

import { tickSurvival, eatMeat } from './survival';
test('survival: fome drena, zera drena vida, carne restaura', () => {
  const s0 = { hunger: 10, hp: 50, maxHp: 100 };
  const s1 = tickSurvival(s0, 100);
  assert.equal(s1.hunger, 0);
  assert.ok(s1.hp < 50);
  const ate = eatMeat(s1, 1);
  assert.equal(ate.ate, true);
  assert.ok(ate.state.hunger > 0);
  assert.equal(eatMeat(s1, 0).ate, false);
  assert.equal(tickSurvival(s0, 100, 'robotico').hunger, 10);
});
