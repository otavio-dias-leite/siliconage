import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyXpGain,
  calculateCombatDamage,
  canCastAbility,
  computePlayerStats,
  consumeItem,
  createDefaultInventory,
  getXpForLevel,
  resolveCircleAabbCollision,
} from './RpgRules';

test('player stats scale with level and equipment', () => {
  const base = computePlayerStats({
    level: 1,
    xp: 0,
    baseAtk: 30,
    baseDef: 10,
    baseHp: 400,
    baseMp: 180,
    equippedWeapon: 'crimson_blade',
    equippedArmor: 'obsidian_plate',
    equippedRelic: '',
  });
  assert.equal(base.atk, 78);
  assert.equal(base.def, 32);
  assert.equal(base.maxHp, 520);

  const upgraded = computePlayerStats({
    level: 15,
    xp: 0,
    baseAtk: 30,
    baseDef: 10,
    baseHp: 400,
    baseMp: 180,
    equippedWeapon: 'aether_greatsword',
    equippedArmor: 'archon_carapace',
    equippedRelic: 'dragon_sigil',
  });
  assert.ok(upgraded.atk > base.atk + 100);
  assert.ok(upgraded.maxHp > base.maxHp + 600);
});

test('XP gain triggers multi-level up accurately', () => {
  const needed = getXpForLevel(1) + getXpForLevel(2);
  const res = applyXpGain(1, 0, needed + 50);
  assert.equal(res.level, 3);
  assert.equal(res.xp, 50);
  assert.equal(res.leveledUp, true);
  assert.equal(res.levelsGained, 2);
});

test('combat damage respects parry, shield, block, combo and overdrive', () => {
  const parried = calculateCombatDamage({
    attackerAtk: 100,
    defenderDef: 20,
    comboStep: 1,
    isHeavy: true,
    overdriveActive: false,
    shieldActive: false,
    isBlocking: false,
    isParryWindow: true,
    critRoll: 0.9,
  });
  assert.equal(parried.damage, 0);
  assert.equal(parried.parried, true);

  const normal = calculateCombatDamage({
    attackerAtk: 100,
    defenderDef: 20,
    comboStep: 1,
    isHeavy: false,
    overdriveActive: false,
    shieldActive: false,
    isBlocking: false,
    isParryWindow: false,
    critRoll: 0.2,
  });

  const heavyOverdriveCrit = calculateCombatDamage({
    attackerAtk: 100,
    defenderDef: 20,
    comboStep: 3,
    isHeavy: true,
    overdriveActive: true,
    shieldActive: false,
    isBlocking: false,
    isParryWindow: false,
    critRoll: 0.95,
  });

  assert.equal(heavyOverdriveCrit.isCrit, true);
  assert.ok(heavyOverdriveCrit.damage > normal.damage * 4);

  const shielded = calculateCombatDamage({
    attackerAtk: 100,
    defenderDef: 20,
    comboStep: 1,
    isHeavy: false,
    overdriveActive: false,
    shieldActive: true,
    isBlocking: false,
    isParryWindow: false,
    critRoll: 0.2,
  });
  assert.ok(shielded.damage < normal.damage * 0.45);
});

test('Silicon Magic cast gate enforces MP and cooldown', () => {
  assert.equal(canCastAbility(100, 45, 0), true);
  assert.equal(canCastAbility(40, 45, 0), false);
  assert.equal(canCastAbility(100, 45, 1.2), false);
});

test('consumable items heal and decrement count safely', () => {
  const inv = createDefaultInventory();
  const res = consumeItem(inv, 'crimson_flask', 200, 960, 100, 420);
  assert.equal(res.used, true);
  assert.equal(res.hp, 560);
  assert.equal(res.inventory.crimson_flask, 4);

  const keyFail = consumeItem(inv, 'crimson_key', 200, 960, 100, 420);
  assert.equal(keyFail.used, false);
});

test('circle-AABB collision pushes actor out of gothic walls', () => {
  const boxes = [{ minX: -2, maxX: 2, minZ: -2, maxZ: 2 }];
  const res = resolveCircleAabbCollision(2.2, 0, 0.6, boxes);
  assert.equal(res.collided, true);
  assert.ok(res.x >= 2.59);
});
