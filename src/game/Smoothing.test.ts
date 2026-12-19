import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  criticallyDamped,
  crossfadeWeight,
  damp,
  movingWithHysteresis,
  smoothstep01,
} from './Smoothing';

test('damp chega ao mesmo lugar em 30, 60 e 144 fps', () => {
  const run = (fps: number) => {
    let v = 0;
    for (let i = 0; i < fps; i++) v = damp(v, 10, 8, 1 / fps);
    return v;
  };
  const [a, b, c] = [run(30), run(60), run(144)];
  assert.ok(Math.abs(a - b) < 0.01 && Math.abs(b - c) < 0.01);
  assert.ok(b > 9.9 && b <= 10);
});

test('mola da câmera assenta sem overshoot nem balanço', () => {
  let pos = 0;
  let vel = 0;
  let max = 0;
  for (let i = 0; i < 240; i++) {
    [pos, vel] = criticallyDamped(pos, vel, 5, 0.16, 1 / 60);
    max = Math.max(max, pos);
  }
  assert.ok(max <= 5.0001, `overshoot: ${max}`);
  assert.equal(pos, 5);
  assert.equal(vel, 0);
});

test('crossfade sobe suave e termina em frame puro', () => {
  assert.equal(crossfadeWeight(0), 0);
  assert.ok(crossfadeWeight(0.035) > 0.4 && crossfadeWeight(0.035) < 0.6);
  assert.equal(crossfadeWeight(0.07), 1);
  assert.equal(crossfadeWeight(1), 1);
  assert.equal(smoothstep01(-1), 0);
  assert.equal(smoothstep01(2), 1);
});

test('histerese andando/parado não pisca no limiar', () => {
  assert.equal(movingWithHysteresis(false, 0.5), false);
  assert.equal(movingWithHysteresis(false, 0.6), true);
  assert.equal(movingWithHysteresis(true, 0.4), true);
  assert.equal(movingWithHysteresis(true, 0.3), false);
});
