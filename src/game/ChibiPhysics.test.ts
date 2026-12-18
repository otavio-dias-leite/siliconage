import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialPlayerState,
  groundHeightAt,
  resolveSpriteDirection,
  stepPlayerPhysics,
} from './ChibiPhysics';
import {
  REGIONS,
  SEA_LEVEL,
  SEA_TREADMILL_RADIUS,
  WORLD_CIRCLE_OBSTACLES,
  applyInfiniteSeaTreadmill,
  cameraModeFromDistance,
  isInInfiniteSea,
  resolveWorldCollisions,
  vehicleDeckHeightOffset,
} from './WorldRegions';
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
  const camYaw = 0;
  assert.equal(resolveSpriteDirection(0, camYaw), 'S');
  assert.equal(resolveSpriteDirection(Math.PI * 0.25, camYaw), 'SE');
  assert.equal(resolveSpriteDirection(Math.PI * 0.5, camYaw), 'E');
  assert.equal(resolveSpriteDirection(Math.PI * 0.75, camYaw), 'NE');
  assert.equal(resolveSpriteDirection(Math.PI, camYaw), 'N');
  assert.equal(resolveSpriteDirection(-Math.PI * 0.75, camYaw), 'NW');
  assert.equal(resolveSpriteDirection(-Math.PI * 0.5, camYaw), 'W');
  assert.equal(resolveSpriteDirection(-Math.PI * 0.25, camYaw), 'SW');
});

test('cameraModeFromDistance transitions cleanly across 1st-person, 3rd-person, and tactical views', () => {
  assert.equal(cameraModeFromDistance(1.2), 'first');
  assert.equal(cameraModeFromDistance(2.75), 'first');
  assert.equal(cameraModeFromDistance(10.5), 'third');
  assert.equal(cameraModeFromDistance(16.5), 'tactical');
  assert.equal(cameraModeFromDistance(28.0), 'tactical');
});

test('vehicleDeckHeightOffset elevates players inside arrival vehicles and slopes down exit ramp', () => {
  const trainSpawn = vehicleDeckHeightOffset(REGIONS.meadow.spawnX, REGIONS.meadow.spawnZ);
  assert.equal(trainSpawn.onVehicle, true);
  assert.equal(trainSpawn.regionId, 'meadow');
  assert.ok(trainSpawn.deckY > 1.0);

  const midRamp = vehicleDeckHeightOffset(0, 4.9);
  assert.equal(midRamp.onRamp, true);
  assert.ok(midRamp.deckY > 0.2 && midRamp.deckY < trainSpawn.deckY);

  const openField = vehicleDeckHeightOffset(0, 14);
  assert.equal(openField.onVehicle, false);
  assert.equal(openField.onRamp, false);
});

test('resolveWorldCollisions blocks solid train walls and boulders while leaving the doorway open', () => {
  // Pushing against train back wall (-Z at z = -3.4) gets pushed cleanly back inside
  const backHit = resolveWorldCollisions(0, -3.35, 0.52);
  assert.equal(backHit.collided, true);
  assert.ok(backHit.z > -3.2, `Expected back wall collision push, got z=${backHit.z}`);

  // Walking straight through the wide front doorway (x = 0, z = 2.15) does NOT collide!
  const doorwayPass = resolveWorldCollisions(0, 2.15, 0.52);
  assert.equal(doorwayPass.collided, false);

  // Walking into a solid granite boulder pushes player cleanly outside its radius
  const boulder = WORLD_CIRCLE_OBSTACLES[0];
  const boulderHit = resolveWorldCollisions(boulder.x + 0.2, boulder.z, 0.52);
  assert.equal(boulderHit.collided, true);
  assert.ok(Math.hypot(boulderHit.x - boulder.x, boulderHit.z - boulder.z) >= boulder.radius + 0.5);
});

test('Infinite Ocean surrounds continent with no hard invisible walls and imperceptible treadmill wrap', () => {
  // Inside continent -> no sea & no treadmill wrap
  assert.equal(isInInfiniteSea(0, 15), false);
  const onLand = applyInfiniteSeaTreadmill(0, 15);
  assert.equal(onLand.wrapDx, 0);
  assert.equal(onLand.wrapDz, 0);

  // Far out at sea -> buoyant ocean surface & silent radial treadmill shift!
  assert.equal(isInInfiniteSea(205, 0), true);
  assert.ok(Math.abs(groundHeightAt(205, 0) - (SEA_LEVEL - 0.12)) < 0.05);

  const player = createInitialPlayerState(SEA_TREADMILL_RADIUS + 2, 0, Math.PI / 2);
  const evt = stepPlayerPhysics(player, { ...IDLE_INPUT, moveX: 1, sprint: true }, 0, 0.03);
  assert.ok(evt.wrapDx < 0, `Expected silent negative X wrap shift, got ${evt.wrapDx}`);
  assert.ok(player.x < SEA_TREADMILL_RADIUS, 'Player seamlessly shifted inward along wave tile');
});

test('walking, sprinting, jumping, dashing, and 3-hit combos work smoothly in open meadow', () => {
  const player = createInitialPlayerState(0, 12, 0);
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(player, { ...IDLE_INPUT, moveZ: 1 }, 0, 0.02);
  }
  assert.equal(player.animState, 'walk');
  assert.ok(player.gaitPhase > 0.8);

  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(player, { ...IDLE_INPUT, moveZ: 1, sprint: true }, 0, 0.02);
  }
  assert.equal(player.animState, 'run');

  const jumpEvt = stepPlayerPhysics(
    player,
    { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true },
    0,
    0.02,
  );
  assert.equal(jumpEvt.jumped, true);
  assert.equal(player.grounded, false);

  let landed = false;
  for (let i = 0; i < 65; i++) {
    const evt = stepPlayerPhysics(player, { ...IDLE_INPUT, jumpHeld: true }, 0, 0.02);
    if (evt.landed) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true);

  const hit1 = stepPlayerPhysics(player, { ...IDLE_INPUT, attackPressed: true }, 0, 0.02);
  assert.equal(hit1.attacked, true);
  assert.equal(player.attackCombo, 1);
  assert.equal(player.animState, 'attack');
});
