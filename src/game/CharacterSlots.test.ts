import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleCharacterSlots,
  characterSlotIndex,
  characterSlotsLoadErrorMessage,
  countCharacterSlots,
  needsCharacterIdBackfill,
  type CharacterSlotDocLike,
} from './CharacterSlots';

function doc(id: string, data: Record<string, unknown>): CharacterSlotDocLike {
  return { id, data };
}

const otavio = doc('slot_0', {
  ownerId: 'account-a', slotIndex: 0, characterId: 'char-otavio-1',
  name: 'Otávio Leite', hairTone: 'obsidian', eyeTone: 'crimson',
  region: 'meadow', armorId: 'none', weaponId: 'gothic_sword',
  level: 4, xp: 65, slimesDefeated: 19, posX: 1, posY: 0, posZ: 2,
});
const otv = doc('slot_1', {
  ownerId: 'account-a', slotIndex: 1, characterId: 'char-otv-0001',
  name: 'Otv', hairTone: 'obsidian', eyeTone: 'crimson',
  region: 'meadow', armorId: 'none', weaponId: 'gothic_sword',
  level: 2, xp: 40, slimesDefeated: 4, posX: 3, posY: 0, posZ: 4,
});

test('regression: account characters load in a fresh browser profile (server docs assemble into slots)', () => {
  const slots = assembleCharacterSlots('account-a', [otavio, otv]);
  assert.equal(countCharacterSlots(slots), 2);
  assert.equal(slots[0]?.name, 'Otávio Leite');
  assert.equal(slots[0]?.level, 4);
  assert.equal(slots[1]?.name, 'Otv');
  assert.equal(slots[1]?.characterId, 'char-otv-0001');
  assert.equal(slots[2], null);
  assert.equal(slots[3], null);
});

test('regression: legacy character documents without ownerId/slotIndex still load by slot_N id', () => {
  // Invisible to the old `where ownerId == uid` cache-first query; direct
  // slot_0..slot_3 reads must still surface them, never as blank slots.
  const legacy = doc('slot_1', {
    name: 'Otv', region: 'meadow', level: 2, xp: 40, slimesDefeated: 4,
  });
  assert.equal(characterSlotIndex(legacy), 1);
  const slots = assembleCharacterSlots('account-a', [legacy]);
  assert.equal(slots[1]?.name, 'Otv');
  assert.equal(slots[1]?.ownerId, 'account-a');
  assert.ok(slots[1]?.characterId);
  assert.equal(needsCharacterIdBackfill(legacy), true);
  assert.equal(needsCharacterIdBackfill(otv), false);
});

test('regression: failed character load shows a visible error, never silent blank slots', () => {
  const denied = characterSlotsLoadErrorMessage(
    Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }),
  );
  assert.match(denied, /Não foi possível carregar os personagens/);
  assert.match(denied, /não foram apagados/);
  assert.match(denied, /Tentar novamente/);
  const offline = characterSlotsLoadErrorMessage(new Error('network unavailable'));
  assert.match(offline, /Não foi possível carregar os personagens/);
  assert.match(offline, /Tentar novamente/);
});

test('malformed slot documents are skipped without hiding valid characters', () => {
  const slots = assembleCharacterSlots('account-a', [
    doc('slot_9', { name: 'Fora' }),
    doc('random-id', { name: 'Sem slot' }),
    otv,
  ]);
  assert.equal(countCharacterSlots(slots), 1);
  assert.equal(slots[1]?.name, 'Otv');
});
