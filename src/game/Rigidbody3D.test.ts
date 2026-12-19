import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PLAYER_CAPSULE,
  applyJumpImpulse,
  stepRigidbodyVertical,
  type Rigidbody3DState,
} from './Rigidbody3D';

const body = (over: Partial<Rigidbody3DState> = {}): Rigidbody3DState => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...over,
});

test('rigidbody: gravidade derruba e o chão segura (colisão)', () => {
  const b = body({ y: 3, grounded: false });
  let landed: number | null = null;
  for (let i = 0; i < 240 && landed === null; i += 1) {
    landed = stepRigidbodyVertical(b, 0, 1 / 120).landedImpactVy;
  }
  assert.equal(b.y, 0);
  assert.equal(b.vy, 0);
  assert.equal(b.grounded, true);
  assert.ok(landed !== null && landed < -3.5);
});

test('rigidbody: impulso de pulo sobe e volta ao chão', () => {
  const b = body();
  applyJumpImpulse(b, 10.8);
  assert.equal(b.grounded, false);
  stepRigidbodyVertical(b, 0, 1 / 120);
  assert.ok(b.y > 0);
  for (let i = 0; i < 480 && !b.grounded; i += 1) {
    stepRigidbodyVertical(b, 0, 1 / 120);
  }
  assert.equal(b.y, 0);
  assert.equal(b.grounded, true);
});

test('rigidbody: cápsula do player chibi definida', () => {
  assert.ok(PLAYER_CAPSULE.radius > 0);
  assert.ok(PLAYER_CAPSULE.height > PLAYER_CAPSULE.radius * 2);
});
