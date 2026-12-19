import test from 'node:test';
import assert from 'node:assert/strict';
import { getAsset } from './catalog/assets';
import {
  INTERIOR_DECORATIONS,
  createDecoration,
  damageDecoration,
  dropForDecoration,
  durabilityForAsset,
  tickDecoration,
} from './Decoration';

test('decoração tem duração (não vida): quebra, dropa material e repara', () => {
  const banco = createDecoration({
    instanceId: 'tavern:banco:0',
    assetId: 'decoration.banco',
    location: 'tavern',
    x: 0,
    z: 0,
    group: 'taverna',
  });
  // Sem campos de ser vivo: nada de hp/alive/hostile.
  assert.equal('hp' in banco, false);
  assert.equal('alive' in banco, false);
  assert.equal('hostile' in banco, false);
  assert.ok(banco.maxDurability > 0);
  assert.equal(banco.durability, banco.maxDurability);
  assert.equal(banco.broken, false);

  const hit = damageDecoration(banco, 3, 1000);
  assert.equal(hit.damageDealt, 3);
  assert.equal(hit.broke, false);
  assert.equal(banco.durability, banco.maxDurability - 3);

  const breaking = damageDecoration(banco, 999, 2000);
  assert.equal(breaking.broke, true);
  assert.equal(banco.broken, true);
  assert.equal(banco.durability, 0);
  assert.ok(breaking.drop.madeira > 0, 'banco dropa madeira');
  assert.ok(banco.repairAtMs > 2000);

  // Quebrada não quebra de novo nem dropa de novo.
  const again = damageDecoration(banco, 999, 3000);
  assert.equal(again.broke, false);
  assert.equal(again.damageDealt, 0);
  assert.equal(again.drop.madeira, 0);

  // Repara/respawna depois do tempo, com duração cheia.
  assert.equal(tickDecoration(banco, banco.repairAtMs - 1), false);
  assert.equal(tickDecoration(banco, banco.repairAtMs), true);
  assert.equal(banco.broken, false);
  assert.equal(banco.durability, banco.maxDurability);
});

test('árvore é decoração (grupo natureza, drop madeira), pedra é neutra', () => {
  const arvore = createDecoration({
    instanceId: 'overworld:arvore:0',
    assetId: 'prop.arvore-planta',
    location: 'overworld',
    x: 30,
    z: 0,
  });
  assert.equal(getAsset('prop.arvore-planta')?.kind, 'decoration');
  assert.equal(arvore.group, 'natureza');
  assert.ok(arvore.maxDurability > durabilityForAsset('decoration.banco'));
  const res = damageDecoration(arvore, 999, 0);
  assert.ok(res.broke && res.drop.madeira >= 3);

  const pedra = createDecoration({
    instanceId: 'overworld:pedra:0',
    assetId: 'decoration.pedra',
    location: 'overworld',
    x: 0,
    z: 0,
  });
  assert.equal(pedra.group, 'neutro');
  assert.ok(dropForDecoration('decoration.pedra').pedra >= 3);
  assert.ok(dropForDecoration('prop.bau-ouro').gold > dropForDecoration('prop.bau').gold);
  assert.ok(dropForDecoration('prop.cristal').cristal > 0);
  assert.ok(dropForDecoration('prop.caixa').madeira > 0);
});

test('interiores decorados: bar com bancada/bancos, ferraria com bigorna/forja', () => {
  const tavern = INTERIOR_DECORATIONS.tavern.map((d) => d.assetId);
  assert.ok(tavern.includes('decoration.bancada-bar'), 'bar sem bancada');
  assert.ok(tavern.filter((id) => id === 'decoration.banco').length >= 4, 'bar sem bancos');
  assert.ok(tavern.includes('decoration.mesa'));
  assert.ok(tavern.includes('prop.barril'));

  const smith = INTERIOR_DECORATIONS.blacksmith.map((d) => d.assetId);
  assert.ok(smith.includes('decoration.bigorna'), 'ferraria sem bigorna');
  assert.ok(smith.includes('decoration.forja'), 'ferraria sem forja');
  assert.ok(smith.includes('decoration.prateleira'));

  const alchemist = INTERIOR_DECORATIONS.alchemist.map((d) => d.assetId);
  assert.ok(alchemist.includes('decoration.frasco'));
  assert.ok(alchemist.includes('decoration.bancada-bar'));

  // Todo interior existente tem decoração e todo asset existe no catálogo.
  for (const [location, specs] of Object.entries(INTERIOR_DECORATIONS)) {
    assert.ok(specs.length >= 5, `${location} com pouca decoração`);
    for (const spec of specs) {
      assert.ok(getAsset(spec.assetId), `${location}: asset inexistente ${spec.assetId}`);
    }
  }
});
