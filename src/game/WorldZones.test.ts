import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS } from './WorldRegions';
import {
  WORLD_ZONES,
  groundIdAt,
  groundLevelAt,
  isWaterGroundAt,
  zoneAt,
} from './WorldZones';

test('chão por tipo: praça, caminho de terra e grama na vila/pradaria', () => {
  assert.equal(groundIdAt(0, 1), 'ground.praca');
  assert.equal(groundIdAt(0, 28), 'ground.terra', 'caminho norte-sul');
  assert.equal(groundIdAt(28, 0), 'ground.terra', 'caminho leste-oeste');
  assert.equal(groundIdAt(40, 40), 'ground.grama');
  assert.equal(groundLevelAt(40, 40), 1);
});

test('chão por tipo: magma na caldeira, pedra no campo vulcânico', () => {
  const mag = REGIONS.magma;
  assert.equal(groundIdAt(mag.centerX, mag.centerZ + 34), 'ground.magma');
  assert.equal(groundIdAt(mag.centerX, mag.centerZ), 'ground.pedra');
  assert.ok(groundLevelAt(mag.centerX, mag.centerZ) >= 2);
});

test('chão por tipo: planalto alto nas montanhas, pedra na encosta', () => {
  const mtn = REGIONS.mountains;
  assert.equal(groundIdAt(mtn.centerX, mtn.centerZ), 'ground.planalto');
  assert.ok(groundLevelAt(mtn.centerX, mtn.centerZ) >= 2);
  assert.ok(groundLevelAt(mtn.centerX, mtn.centerZ) <= 10);
  assert.equal(groundIdAt(mtn.centerX + 55, mtn.centerZ), 'ground.pedra');
});

test('chão por tipo: areia nível 0 na praia e na costa, água no mar', () => {
  const bch = REGIONS.beach;
  assert.equal(groundIdAt(bch.centerX, bch.centerZ), 'ground.areia');
  assert.equal(groundLevelAt(bch.centerX, bch.centerZ), 0);
  assert.equal(groundIdAt(0, 140), 'ground.areia', 'anel de costa');
  assert.equal(groundIdAt(0, 190), 'ground.agua');
  assert.ok(isWaterGroundAt(0, 190));
  assert.ok(!isWaterGroundAt(0, 0));
});

test('pontes vencem água/magma no seu retângulo', () => {
  const bch = REGIONS.beach;
  assert.equal(groundIdAt(bch.centerX, bch.centerZ + 30), 'ground.ponte');
  const mag = REGIONS.magma;
  assert.equal(groundIdAt(mag.centerX, mag.centerZ + 16), 'ground.ponte');
});

test('mundo dividido: zonas cobrem as 4 regiões com elemento e cor', () => {
  const regions = new Set(WORLD_ZONES.map((z) => z.region));
  assert.deepEqual([...regions].sort(), ['beach', 'magma', 'meadow', 'mountains']);
  for (const zone of WORLD_ZONES) {
    assert.ok(zone.name.length > 0, zone.id);
    assert.ok(zone.groundId.startsWith('ground.'), zone.id);
    assert.ok(zone.element.length > 0, zone.id);
    assert.match(zone.colorHex, /^#[0-9a-f]{6}$/i, zone.id);
    assert.ok(zone.level >= 0 && zone.level <= 10, zone.id);
    assert.ok(zone.rect || zone.radius, zone.id);
  }
  // Cada centro de região cai numa zona da própria região.
  for (const region of Object.values(REGIONS)) {
    assert.equal(zoneAt(region.centerX, region.centerZ).region, region.id);
  }
});

test('divisão é determinística e total (qualquer ponto tem chão)', () => {
  for (let x = -220; x <= 220; x += 17) {
    for (let z = -220; z <= 220; z += 19) {
      const zone = zoneAt(x, z);
      assert.ok(zone.groundId.startsWith('ground.'), `${x},${z}`);
      assert.equal(groundIdAt(x, z), zone.groundId);
    }
  }
});
