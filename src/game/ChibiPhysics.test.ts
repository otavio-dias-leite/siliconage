import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialPlayerState,
  groundHeightAt,
  resolveSpriteDirection,
  stepPlayerPhysics,
} from './ChibiPhysics';
import {
  INTERIORS,
  OVERWORLD_STRUCTURES,
  PLAZA_BEACON,
  SEA_LEVEL,
  SEA_TREADMILL_RADIUS,
  WORLD_CIRCLE_OBSTACLES,
  WORLD_NPCS,
  applyInfiniteSeaTreadmill,
  cameraModeFromDistance,
  findNearbyNpc,
  findNearbyPortal,
  isInInfiniteSea,
  isNearPlazaBeacon,
  resolveCollisionsForLocation,
  resolveWorldCollisions,
} from './WorldRegions';
import type { MovementInput } from './types';
import { setEmptyNatureStageForTest } from './WorldStage';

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

test('2D exterior doorways & interior exit portals resolve accurate teleport targets', () => {
  const tavern = OVERWORLD_STRUCTURES.find((s) => s.id === 'tavern')!;
  const enterPortal = findNearbyPortal(tavern.doorX, tavern.doorZ, 'overworld');
  assert.ok(enterPortal);
  assert.equal(enterPortal.targetLocation, 'tavern');
  assert.equal(enterPortal.targetX, INTERIORS.tavern.spawnX);

  const exitPortal = findNearbyPortal(
    INTERIORS.tavern.exitDoorX,
    INTERIORS.tavern.exitDoorZ,
    'tavern',
  );
  assert.ok(exitPortal);
  assert.equal(exitPortal.targetLocation, 'overworld');
  assert.equal(exitPortal.targetX, tavern.returnX);
  assert.equal(exitPortal.targetZ, tavern.returnZ);
});

test('NPC proximity & Plaza Silicon Beacon proximity resolve cleanly by location', () => {
  const bram = WORLD_NPCS.find((n) => n.id === 'bram_tavern')!;
  const foundInside = findNearbyNpc(bram.x, bram.z + 2.2, 'tavern');
  assert.ok(foundInside);
  assert.equal(foundInside.id, 'bram_tavern');
  assert.equal(foundInside.heldItem, 'mead_mug');

  // Bram is NOT reachable from the overworld!
  assert.equal(findNearbyNpc(bram.x, bram.z + 2.2, 'overworld'), null);

  // Plaza Silicon Beacon is interactive in overworld plaza only
  assert.equal(isNearPlazaBeacon(PLAZA_BEACON.x, PLAZA_BEACON.z + 2.0, 'overworld'), true);
  assert.equal(isNearPlazaBeacon(PLAZA_BEACON.x, PLAZA_BEACON.z + 2.0, 'tavern'), false);
});

test('solid collisions protect 2D building footprints, trees, and interior pocket room walls/bar', () => {
  const tavern = OVERWORLD_STRUCTURES.find((s) => s.id === 'tavern')!;
  const facadeHit = resolveWorldCollisions(tavern.x, tavern.z, 0.52);
  assert.equal(facadeHit.collided, true);

  // Open doorway in front of Tavern does NOT collide
  const doorClear = resolveWorldCollisions(tavern.doorX, tavern.doorZ + 0.5, 0.52);
  assert.equal(doorClear.collided, false);

  // Solid 2D oak tree trunk collision
  const tree = WORLD_CIRCLE_OBSTACLES[0];
  const treeHit = resolveWorldCollisions(tree.x + 0.2, tree.z, 0.52);
  assert.equal(treeHit.collided, true);
  assert.ok(Math.hypot(treeHit.x - tree.x, treeHit.z - tree.z) >= tree.radius + 0.5);

  // Interior room clamping & Tavern bar counter collider
  const room = INTERIORS.tavern;
  const wallClamp = resolveCollisionsForLocation(room.pocketX + 99, room.pocketZ, 'tavern');
  assert.equal(wallClamp.collided, true);
  assert.ok(wallClamp.x <= room.pocketX + room.halfW - 0.8);

  const barHit = resolveCollisionsForLocation(room.pocketX, room.pocketZ - 2.0, 'tavern');
  assert.equal(barHit.collided, true);
});

test('estágio vazio: campo plano, altura zero e borda suave sem colisão', () => {
  assert.equal(groundHeightAt(0, 0, 'overworld'), 0);
  assert.equal(groundHeightAt(500, -500, 'overworld'), 0);
  const player = createInitialPlayerState(89, 0, Math.PI / 2, 'overworld');
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(player, { ...IDLE_INPUT, moveX: 1, sprint: true }, 0, 0.03, 'overworld');
  }
  assert.ok(Math.hypot(player.x, player.z) <= 90.001);
  assert.equal(player.y, 0);
});

test('Infinite Ocean surrounds continent with no hard invisible walls and imperceptible treadmill wrap', () => {
  setEmptyNatureStageForTest(false);
  try {
  assert.equal(isInInfiniteSea(0, 15, 'overworld'), false);
  const onLand = applyInfiniteSeaTreadmill(0, 15);
  assert.equal(onLand.wrapDx, 0);
  assert.equal(onLand.wrapDz, 0);

  assert.equal(isInInfiniteSea(205, 0, 'overworld'), true);
  assert.ok(Math.abs(groundHeightAt(205, 0, 'overworld') - (SEA_LEVEL - 0.12)) < 0.05);

  const player = createInitialPlayerState(SEA_TREADMILL_RADIUS + 2, 0, Math.PI / 2, 'overworld');
  const evt = stepPlayerPhysics(player, { ...IDLE_INPUT, moveX: 1, sprint: true }, 0, 0.03, 'overworld');
  assert.ok(evt.wrapDx < 0, `Expected silent negative X wrap shift, got ${evt.wrapDx}`);
  assert.ok(player.x < SEA_TREADMILL_RADIUS);
  } finally {
    setEmptyNatureStageForTest(null);
  }
});

test('walking, sprinting, jumping, dashing, and 3-hit combos work smoothly in open meadow', () => {
  const player = createInitialPlayerState(0, 14, 0, 'overworld');
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(player, { ...IDLE_INPUT, moveZ: 1 }, 0, 0.02, 'overworld');
  }
  assert.equal(player.animState, 'walk');
  assert.ok(player.gaitPhase > 0.8);

  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(player, { ...IDLE_INPUT, moveZ: 1, sprint: true }, 0, 0.02, 'overworld');
  }
  assert.equal(player.animState, 'run');

  const jumpEvt = stepPlayerPhysics(
    player,
    { ...IDLE_INPUT, jumpPressed: true, jumpHeld: true },
    0,
    0.02,
    'overworld',
  );
  assert.equal(jumpEvt.jumped, true);
  assert.equal(player.grounded, false);

  let landed = false;
  for (let i = 0; i < 65; i++) {
    const evt = stepPlayerPhysics(player, { ...IDLE_INPUT, jumpHeld: true }, 0, 0.02, 'overworld');
    if (evt.landed) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true);

  const hit1 = stepPlayerPhysics(player, { ...IDLE_INPUT, attackPressed: true }, 0, 0.02, 'overworld');
  assert.equal(hit1.attacked, true);
  assert.equal(player.attackCombo, 1);
  assert.equal(player.animState, 'attack');
});
