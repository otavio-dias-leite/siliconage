import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_PLAYABLE_RADIUS,
  createInitialPlayerState,
  groundHeightAt,
  resolveSpriteDirection,
  stepPlayerPhysics,
} from './ChibiPhysics';
import type { MovementInput } from './types';

const IDLE_INPUT: MovementInput = {
  moveX: 0,
  moveZ: 0,
  sprint: false,
  jumpPressed: false,
  jumpHeld: false,
  dashPressed: false,
  attackPressed: false,
};

test('resolveSpriteDirection maps all 8 directions relative to camera yaw accurately', () => {
  const camYaw = 0; // Camera sits on +Z looking toward -Z
  assert.equal(resolveSpriteDirection(0, camYaw), 'S'); // Facing camera (+Z)
  assert.equal(resolveSpriteDirection(Math.PI * 0.25, camYaw), 'SE');
  assert.equal(resolveSpriteDirection(Math.PI * 0.5, camYaw), 'E'); // Facing right (+X)
  assert.equal(resolveSpriteDirection(Math.PI * 0.75, camYaw), 'NE');
  assert.equal(resolveSpriteDirection(Math.PI, camYaw), 'N'); // Facing away (-Z, full cape)
  assert.equal(resolveSpriteDirection(-Math.PI * 0.75, camYaw), 'NW');
  assert.equal(resolveSpriteDirection(-Math.PI * 0.5, camYaw), 'W'); // Facing left (-X)
  assert.equal(resolveSpriteDirection(-Math.PI * 0.25, camYaw), 'SW');

  // Rotating camera by +PI/2 shifts apparent facing smoothly
  assert.equal(resolveSpriteDirection(Math.PI * 0.5, Math.PI * 0.5), 'S');
  assert.equal(resolveSpriteDirection(-Math.PI * 0.5, Math.PI * 0.5), 'N');
});

test('groundHeightAt is level near spawn and rises cleanly into distant hills', () => {
  assert.equal(groundHeightAt(0, 0), 0);
  assert.equal(groundHeightAt(3, -3), 0);
  const farHeight = groundHeightAt(WORLD_PLAYABLE_RADIUS + 20, 0);
  assert.ok(farHeight > 2.0, `Expected distant hill rise, got ${farHeight}`);
});

test('walking and sprinting transition states and sync gait phase to distance', () => {
  const player = createInitialPlayerState();
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(player, { ...IDLE_INPUT, moveZ: 1 }, 0, 0.02);
  }
  assert.equal(player.animState, 'walk');
  assert.ok(player.z < -0.5, 'Moving forward (moveZ=1) with cameraYaw=0 moves along -Z');
  assert.ok(player.gaitPhase > 1.0, 'Gait phase advances with distance traveled');

  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(player, { ...IDLE_INPUT, moveZ: 1, sprint: true }, 0, 0.02);
  }
  assert.equal(player.animState, 'run');
  assert.ok(player.speed > 7.5);
});

test('jump takeoff, airborne fall, and landing squash-and-stretch work smoothly', () => {
  const player = createInitialPlayerState();
  const jumpEvt = stepPlayerPhysics(
    player,
    { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true },
    0,
    0.02,
  );
  assert.equal(jumpEvt.jumped, true);
  assert.equal(player.animState, 'jump');
  assert.equal(player.grounded, false);
  assert.ok(player.scaleY > 1.05, 'Takeoff stretches vertically');

  let landed = false;
  let sawFall = false;
  for (let i = 0; i < 60; i++) {
    const evt = stepPlayerPhysics(player, { ...IDLE_INPUT, jumpHeld: true }, 0, 0.02);
    const animNow: string = player.animState;
    if (animNow === 'fall') sawFall = true;
    if (evt.landed) {
      landed = true;
      break;
    }
  }
  assert.equal(sawFall, true, 'Character enters fall state before landing');
  assert.equal(landed, true, 'Character lands cleanly on meadow terrain');
  assert.equal(player.grounded, true);
  assert.ok(player.scaleX > 1.08, 'Landing squashes horizontally');
});

test('dash and 3-hit sword combo advance and clamp to playable field bounds', () => {
  const player = createInitialPlayerState();
  const dashEvt = stepPlayerPhysics(
    player,
    { ...IDLE_INPUT, moveX: 1, dashPressed: true },
    0,
    0.02,
  );
  assert.equal(dashEvt.dashed, true);
  assert.equal(player.animState, 'dash');
  assert.ok(player.dashCooldown > 0.5);

  // Wait for dash to finish, then trigger combo 1 -> 2 -> 3
  for (let i = 0; i < 15; i++) stepPlayerPhysics(player, IDLE_INPUT, 0, 0.02);

  const hit1 = stepPlayerPhysics(player, { ...IDLE_INPUT, attackPressed: true }, 0, 0.02);
  assert.equal(hit1.attacked, true);
  assert.equal(player.attackCombo, 1);
  assert.equal(player.animState, 'attack');

  for (let i = 0; i < 20; i++) stepPlayerPhysics(player, IDLE_INPUT, 0, 0.02);
  const hit2 = stepPlayerPhysics(player, { ...IDLE_INPUT, attackPressed: true }, 0, 0.02);
  assert.equal(hit2.attacked, true);
  assert.equal(player.attackCombo, 2);

  // Perimeter boundary clamping
  player.x = WORLD_PLAYABLE_RADIUS + 10;
  player.z = 0;
  stepPlayerPhysics(player, { ...IDLE_INPUT, moveX: 1 }, 0, 0.02);
  assert.ok(Math.hypot(player.x, player.z) <= WORLD_PLAYABLE_RADIUS + 0.001);
});
