import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WITNESS_RADIUS_TILES,
  applyWitnessHostility,
  groupTurnedMessage,
  interiorGroupFor,
  npcGroupFor,
  slimeGroupFor,
  type WitnessEntity,
} from './Groups';

const witness = (over: Partial<WitnessEntity>): WitnessEntity => ({
  id: 'w1',
  group: 'taverna',
  x: 0,
  z: 0,
  location: 'tavern',
  alive: true,
  hostile: false,
  ...over,
});

test('destruir objeto do grupo gera hostilidade da testemunha do mesmo grupo', () => {
  // Player quebra um banco da taverna dentro do bar; Bram (taverna) vê.
  const bram = witness({ id: 'bram_tavern' });
  const res = applyWitnessHostility(
    { group: 'taverna', x: 2, z: 1, location: 'tavern', kind: 'decoration' },
    [bram],
  );
  assert.deepEqual(res.newlyHostileIds, ['bram_tavern']);
  assert.deepEqual(res.groupsTurned, ['taverna']);
  assert.equal(groupTurnedMessage('taverna'), 'A taverna se voltou contra você!');
});

test('mundo aberto: testemunha dentro do raio vira inimiga, fora não', () => {
  const perto = witness({
    id: 'lobo', group: 'natureza', location: 'overworld',
    x: WITNESS_RADIUS_TILES - 1, z: 0,
  });
  const longe = witness({
    id: 'vaca', group: 'natureza', location: 'overworld',
    x: WITNESS_RADIUS_TILES + 5, z: 0,
  });
  // Derrubar árvore da natureza enfurece só quem viu.
  const res = applyWitnessHostility(
    { group: 'natureza', x: 0, z: 0, location: 'overworld', kind: 'decoration' },
    [perto, longe],
  );
  assert.deepEqual(res.newlyHostileIds, ['lobo']);
});

test('outro grupo, neutro, morto, outro local e já hostil não geram', () => {
  const event = {
    group: 'ferraria' as const, x: 0, z: 0,
    location: 'blacksmith' as const, kind: 'decoration' as const,
  };
  const outroGrupo = witness({ id: 'bram', group: 'taverna', location: 'blacksmith' });
  const morto = witness({ id: 'hilda', group: 'ferraria', location: 'blacksmith', alive: false });
  const outroLocal = witness({ id: 'hilda2', group: 'ferraria', location: 'tavern' });
  const jaHostil = witness({ id: 'hilda3', group: 'ferraria', location: 'blacksmith', hostile: true });
  const res = applyWitnessHostility(event, [outroGrupo, morto, outroLocal, jaHostil]);
  assert.deepEqual(res.newlyHostileIds, []);
  assert.deepEqual(res.groupsTurned, []);

  // Pedra neutra quebrada: ninguém se vinga, mesmo com testemunha colada.
  const neutro = applyWitnessHostility(
    { group: 'neutro', x: 0, z: 0, location: 'overworld', kind: 'decoration' },
    [witness({ id: 'lobo', group: 'neutro', location: 'overworld' })],
  );
  assert.deepEqual(neutro.newlyHostileIds, []);
});

test('matar vivo do grupo também gera hostilidade (vítima não testemunha)', () => {
  const vitima = witness({ id: 'slime1', group: 'slimes', location: 'overworld' });
  const colega = witness({ id: 'slime2', group: 'slimes', location: 'overworld', x: 5 });
  const res = applyWitnessHostility(
    {
      group: 'slimes', x: 0, z: 0, location: 'overworld',
      kind: 'living', victimId: 'slime1',
    },
    [vitima, colega],
  );
  assert.deepEqual(res.newlyHostileIds, ['slime2']);
});

test('atribuição de grupo: NPCs, slimes e interiores', () => {
  assert.equal(npcGroupFor('bram_tavern', 'barkeep', 'tavern'), 'taverna');
  assert.equal(npcGroupFor('hilda_smith', 'blacksmith', 'blacksmith'), 'ferraria');
  assert.equal(npcGroupFor('orin_alchemist', 'alchemist', 'alchemist'), 'alquimista');
  assert.equal(npcGroupFor('vargas_village', 'conductor', 'overworld'), 'vila-pradaria');
  assert.equal(slimeGroupFor('magma'), 'magma');
  assert.equal(slimeGroupFor('meadow'), 'slimes');
  assert.equal(interiorGroupFor('tavern'), 'taverna');
  assert.equal(interiorGroupFor('train_magma'), 'magma');
});
