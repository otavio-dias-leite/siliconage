import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BEACON_ORDER,
  BeaconColorTransition,
  beaconPrompt,
  beaconPulse,
  beaconSpark,
  hexToRgb,
  mixHexColors,
  nextBeaconColor,
  rgbToHex,
  smoothstep,
} from './Beacon';
import { BEACON_PALETTE } from './WorldRegions';

test('ciclo do farol avança cyan -> crimson -> amber -> emerald -> cyan', () => {
  assert.deepEqual(BEACON_ORDER, ['cyan', 'crimson', 'amber', 'emerald']);
  assert.equal(nextBeaconColor('cyan'), 'crimson');
  assert.equal(nextBeaconColor('crimson'), 'amber');
  assert.equal(nextBeaconColor('amber'), 'emerald');
  assert.equal(nextBeaconColor('emerald'), 'cyan');
});

test('hexToRgb/rgbToHex fazem ida e volta nas cores da paleta', () => {
  for (const id of BEACON_ORDER) {
    const hex = BEACON_PALETTE[id].hex;
    assert.equal(rgbToHex(hexToRgb(hex)), hex);
    assert.equal(rgbToHex(hexToRgb(BEACON_PALETTE[id].num)), hex);
  }
  assert.deepEqual(hexToRgb('#22d3ee'), { r: 0x22, g: 0xd3, b: 0xee });
});

test('mixHexColors prende t nas pontas e interpola no meio', () => {
  assert.equal(mixHexColors('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHexColors('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHexColors('#000000', '#ffffff', -3), '#000000');
  assert.equal(mixHexColors('#000000', '#ffffff', 7), '#ffffff');
  const mid = hexToRgb(mixHexColors('#000000', '#ffffff', 0.5));
  assert.ok(mid.r > 110 && mid.r < 145, `meio cinza, veio ${mid.r}`);
  // smoothstep: começo mais lento que linear, fim também.
  assert.ok(smoothstep(0.25) < 0.25);
  assert.ok(smoothstep(0.75) > 0.75);
  assert.equal(smoothstep(0.5), 0.5);
});

test('transição de cor interpola suave e assenta no alvo', () => {
  const tr = new BeaconColorTransition('cyan', 1.6);
  assert.equal(tr.currentHex, BEACON_PALETTE.cyan.hex);
  assert.equal(tr.settled, true);

  tr.setTarget('crimson');
  assert.equal(tr.settled, false);
  // Logo após sintonizar, a cor ainda é (quase) a antiga: sem salto.
  assert.equal(tr.currentHex, BEACON_PALETTE.cyan.hex);

  const halfway = tr.advance(0.8);
  assert.notEqual(halfway, BEACON_PALETTE.cyan.hex);
  assert.notEqual(halfway, BEACON_PALETTE.crimson.hex);

  const done = tr.advance(0.8);
  assert.equal(done, BEACON_PALETTE.crimson.hex);
  assert.equal(tr.settled, true);
  // Avançar depois de assentada não muda nada.
  assert.equal(tr.advance(5), BEACON_PALETTE.crimson.hex);
});

test('retarget no meio da transição parte da cor exibida (sem salto)', () => {
  const tr = new BeaconColorTransition('cyan', 1.6);
  tr.setTarget('crimson');
  const mid = tr.advance(0.8);
  tr.setTarget('emerald'); // outro jogador sintonizou de novo
  assert.equal(tr.currentHex, mid);
  assert.equal(tr.targetId, 'emerald');
  assert.equal(tr.advance(1.6), BEACON_PALETTE.emerald.hex);
});

test('setTarget para a mesma cor assentada é no-op', () => {
  const tr = new BeaconColorTransition('amber', 1.6);
  tr.setTarget('amber');
  assert.equal(tr.settled, true);
  assert.equal(tr.currentHex, BEACON_PALETTE.amber.hex);
});

test('pulso do farol fica em faixas suaves e gira o anel', () => {
  for (let t = 0; t < 20; t += 0.37) {
    const p = beaconPulse(t);
    assert.ok(Math.abs(p.floatY) <= 0.15);
    assert.ok(p.crystalScale > 0.94 && p.crystalScale < 1.06);
    assert.ok(p.glowOpacity > 0.3 && p.glowOpacity < 0.7);
    assert.ok(p.beamOpacity > 0.08 && p.beamOpacity < 0.24);
    assert.ok(p.lightIntensity > 15 && p.lightIntensity < 36);
  }
  assert.ok(beaconPulse(10).ringRotation > beaconPulse(5).ringRotation);
});

test('faíscas sobem, somem nas pontas e são determinísticas', () => {
  for (let i = 0; i < 26; i++) {
    const s = beaconSpark(i, 3.3);
    assert.ok(s.alpha >= 0 && s.alpha <= 1);
    assert.ok(s.height >= 2.1 && s.height <= 5.0);
    assert.ok(s.radius >= 0.55 && s.radius <= 1.4);
    assert.deepEqual(beaconSpark(i, 3.3), s);
  }
  // Índices diferentes não sobem todos juntos.
  const heights = new Set(
    Array.from({ length: 12 }, (_, i) => beaconSpark(i, 1).height.toFixed(3)),
  );
  assert.ok(heights.size > 8);
});

test('prompt do farol nomeia cor atual e próxima em português', () => {
  const prompt = beaconPrompt('cyan');
  assert.match(prompt.label, /Sintonizar Farol Silícico/);
  assert.match(prompt.label, /Ciano/);
  assert.match(prompt.sublabel, /Carmesim/);
  assert.match(beaconPrompt('emerald').sublabel, /Ciano/);
});
