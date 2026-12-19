import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamage,
  canDealContactDamage,
  createLiving,
  dropsForLiving,
  healLiving,
  isInAttackArc,
  respawnInSec,
  tickLiving,
} from './Living';

test('vivo tem HP, recebe dano e morre só uma vez', () => {
  const npc = createLiving('npc', 30);
  assert.equal(npc.hp, 30);
  assert.ok(npc.alive);
  const hit = applyDamage(npc, 12, 1000, { provoke: true });
  assert.equal(hit.damageDealt, 12);
  assert.equal(hit.hpLeft, 18);
  assert.equal(hit.died, false);
  assert.ok(npc.hostile, 'NPC provocado fica hostil');
  const kill = applyDamage(npc, 999, 2000);
  assert.equal(kill.died, true);
  assert.equal(kill.damageDealt, 18, 'dano limitado ao HP restante');
  assert.equal(npc.hp, 0);
  assert.ok(!npc.alive);
  const again = applyDamage(npc, 10, 3000);
  assert.equal(again.damageDealt, 0);
  assert.equal(again.died, false, 'morto não morre de novo');
});

test('morte agenda respawn e tick revive com HP cheio sem hostilidade', () => {
  const slime = createLiving('creature', 3, true);
  applyDamage(slime, 3, 10_000);
  assert.ok(slime.respawnAtMs > 10_000);
  assert.ok(respawnInSec(slime, 10_000) > 0);
  assert.equal(tickLiving(slime, slime.respawnAtMs - 1), false);
  assert.ok(!slime.alive);
  assert.equal(tickLiving(slime, slime.respawnAtMs), true);
  assert.ok(slime.alive);
  assert.equal(slime.hp, slime.maxHp);
  assert.equal(slime.hostile, false);
  assert.equal(respawnInSec(slime, 999_999), 0);
});

test('player, NPC e criatura: todos matáveis com respawn próprio (árvore é decoração, não vivo)', () => {
  for (const kind of ['player', 'npc', 'creature'] as const) {
    const being = createLiving(kind, 10);
    const res = applyDamage(being, 10, 0);
    assert.ok(res.died, kind);
    assert.ok(being.respawnAtMs > 0, kind);
    assert.ok(tickLiving(being, being.respawnAtMs), kind);
    assert.ok(being.alive, kind);
  }
});

test('cura não passa do máximo nem revive morto', () => {
  const p = createLiving('player', 100);
  applyDamage(p, 40, 0);
  assert.equal(healLiving(p, 999), 40);
  assert.equal(p.hp, 100);
  applyDamage(p, 100, 0);
  assert.equal(healLiving(p, 50), 0);
  assert.ok(!p.alive);
});

test('drops por tipo: criatura carne+ouro+XP, NPC ouro+XP', () => {
  const creature = dropsForLiving('creature');
  assert.ok(creature.meat >= 1 && creature.gold > 0 && creature.xp > 0);
  const npc = dropsForLiving('npc');
  assert.equal(npc.meat, 0);
  assert.ok(npc.gold > 0 && npc.xp > 0);
  assert.deepEqual(dropsForLiving('player'), { meat: 0, gold: 0, xp: 0 });
});

test('dano de contato respeita cooldown', () => {
  assert.ok(canDealContactDamage(0, 1000));
  assert.ok(!canDealContactDamage(1000, 1500));
  assert.ok(canDealContactDamage(1000, 1900));
});

test('arco de ataque: frente acerta, costas não, colado sempre', () => {
  // Atacante na origem virado p/ +Z (sul).
  assert.ok(isInAttackArc(0, 0, 0, 0, 2, 3));
  assert.ok(!isInAttackArc(0, 0, 0, 0, -2, 3));
  assert.ok(isInAttackArc(0, 0, 0, 0, -1, 3), 'colado acerta mesmo atrás');
  assert.ok(!isInAttackArc(0, 0, 0, 0, 9, 3), 'fora do alcance');
});
