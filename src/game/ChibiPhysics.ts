import type {
  LocationId,
  MovementInput,
  PhysicsStepEvents,
  PlayerState,
  SpriteDirection,
} from './types';
import { direction8FromAngle } from './Direction8';
import {
  applyInfiniteSeaTreadmill,
  groundHeightForLocation,
  resolveCollisionsForLocation,
} from './WorldRegions';
import { clampToField, isEmptyNatureStage } from './WorldStage';

export const WALK_SPEED = 6.2;
export const RUN_SPEED = 10.6;
export const DASH_SPEED = 18.5;
export const DASH_DURATION = 0.22;
export const DASH_COOLDOWN = 0.85;
export const GRAVITY = 28.0;
export const JUMP_VELOCITY = 10.8;
export const COYOTE_TIME = 0.12;
export const JUMP_BUFFER_TIME = 0.14;

/** Re-export deterministic terrain + interior floor height for physics & tests */
export function groundHeightAt(
  x: number,
  z: number,
  location: LocationId = 'overworld',
): number {
  // Estágio vazio: campo plano, altura zero em todo lugar.
  if (isEmptyNatureStage()) return 0;
  return groundHeightForLocation(x, z, location);
}

/**
 * Resolves the 8-direction 2D chibi sprite orientation (`S, SE, E, NE, N, NW, W, SW`)
 * relative to the current 3D camera yaw angle so turning the camera smoothly reveals
 * all 8 faces!
 */
export function resolveSpriteDirection(
  facingAngle: number,
  cameraYaw: number,
): SpriteDirection {
  return direction8FromAngle(facingAngle, cameraYaw);
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createInitialPlayerState(
  spawnX = 0,
  spawnZ = 0,
  facingAngle = 0,
  location: LocationId = 'overworld',
): PlayerState {
  const y = groundHeightAt(spawnX, spawnZ, location);
  return {
    x: spawnX,
    y,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    facingAngle,
    grounded: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirZ: 1,
    attackTimer: 0,
    attackDuration: 0.34,
    attackCombo: 0,
    comboResetTimer: 0,
    landTimer: 0,
    animState: 'idle',
    gaitPhase: 0,
    animTime: 0,
    scaleX: 1,
    scaleY: 1,
    stepDistAccum: 0,
  };
}

/**
 * Pure deterministic 2.5D character kinematics, solid world/interior collision resolution,
 * and imperceptible infinite-ocean treadmill step!
 */
export function stepPlayerPhysics(
  state: PlayerState,
  input: MovementInput,
  cameraYaw: number,
  rawDt: number,
  location: LocationId = 'overworld',
): PhysicsStepEvents {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: PhysicsStepEvents = {
    footstep: false,
    jumped: false,
    landed: false,
    dashed: false,
    attacked: false,
    wrapDx: 0,
    wrapDz: 0,
  };

  state.animTime += dt;
  state.dashCooldown = Math.max(0, state.dashCooldown - dt);
  state.landTimer = Math.max(0, state.landTimer - dt);

  if (state.comboResetTimer > 0) {
    state.comboResetTimer = Math.max(0, state.comboResetTimer - dt);
    if (state.comboResetTimer === 0) state.attackCombo = 0;
  }

  if (input.jumpPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  if (state.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Camera-relative horizontal wish direction
  const inputLen = Math.hypot(input.moveX, input.moveZ);
  const normX = inputLen > 0.05 ? input.moveX / Math.max(1, inputLen) : 0;
  const normZ = inputLen > 0.05 ? input.moveZ / Math.max(1, inputLen) : 0;

  const sinY = Math.sin(cameraYaw);
  const cosY = Math.cos(cameraYaw);
  const wishX = normX * cosY - normZ * sinY;
  const wishZ = -normX * sinY - normZ * cosY;
  const wishLen = Math.hypot(wishX, wishZ);

  // Trigger 3-hit melee combo
  if (input.attackPressed && state.attackTimer <= 0.04 && state.dashTimer <= 0) {
    state.attackCombo = (state.attackCombo % 3) + 1;
    state.attackDuration = state.attackCombo === 3 ? 0.42 : 0.32;
    state.attackTimer = state.attackDuration;
    state.comboResetTimer = 1.05;
    state.scaleX = 1.1;
    state.scaleY = 0.92;
    events.attacked = true;
    const lunge = state.attackCombo === 3 ? 5.6 : 3.4;
    state.vx = Math.sin(state.facingAngle) * lunge;
    state.vz = Math.cos(state.facingAngle) * lunge;
  }

  // Trigger crisp dash burst
  if (input.dashPressed && state.dashCooldown <= 0 && state.dashTimer <= 0) {
    state.dashTimer = DASH_DURATION;
    state.dashCooldown = DASH_COOLDOWN;
    state.attackTimer = 0;
    if (wishLen > 0.1) {
      state.dashDirX = wishX / wishLen;
      state.dashDirZ = wishZ / wishLen;
      state.facingAngle = Math.atan2(state.dashDirX, state.dashDirZ);
    } else {
      state.dashDirX = Math.sin(state.facingAngle);
      state.dashDirZ = Math.cos(state.facingAngle);
    }
    state.scaleX = 1.18;
    state.scaleY = 0.84;
    events.dashed = true;
  }

  // Horizontal velocity integration
  if (state.dashTimer > 0) {
    state.dashTimer = Math.max(0, state.dashTimer - dt);
    state.vx = state.dashDirX * DASH_SPEED;
    state.vz = state.dashDirZ * DASH_SPEED;
  } else if (state.attackTimer > 0) {
    state.attackTimer = Math.max(0, state.attackTimer - dt);
    const decay = Math.exp(-10 * dt);
    state.vx *= decay;
    state.vz *= decay;
  } else {
    const targetSpeed = input.sprint ? RUN_SPEED : WALK_SPEED;
    const targetVx = wishX * targetSpeed;
    const targetVz = wishZ * targetSpeed;
    const accelRate = wishLen > 0.05 ? (state.grounded ? 16 : 9) : state.grounded ? 18 : 4;
    const alpha = 1 - Math.exp(-accelRate * dt);
    state.vx += (targetVx - state.vx) * alpha;
    state.vz += (targetVz - state.vz) * alpha;

    if (wishLen > 0.08) {
      const desiredAngle = Math.atan2(wishX, wishZ);
      const diff = normalizeAngle(desiredAngle - state.facingAngle);
      state.facingAngle = normalizeAngle(state.facingAngle + diff * Math.min(1, dt * 16));
    }
  }

  // Coyote-time + jump-buffer takeoff
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.attackTimer = 0;
    state.scaleX = 0.84;
    state.scaleY = 1.22;
    events.jumped = true;
  }

  if (!input.jumpHeld && state.vy > 4.2) {
    state.vy *= Math.exp(-8 * dt);
  }

  state.vy -= GRAVITY * dt;

  const prevX = state.x;
  const prevZ = state.z;
  const candidateX = state.x + state.vx * dt;
  const candidateZ = state.z + state.vz * dt;

  // 1. Solid overworld OR interior pocket room collision resolution.
  // Estágio vazio: sem nada no campo — sem colisão, só a borda suave.
  const resolved = isEmptyNatureStage()
    ? clampToField(candidateX, candidateZ)
    : resolveCollisionsForLocation(candidateX, candidateZ, location);
  const horizMoved = Math.hypot(resolved.x - prevX, resolved.z - prevZ);

  // 2. Imperceptible Infinite Ocean treadmill wrap (overworld only!)
  if (isEmptyNatureStage()) {
    state.x = resolved.x;
    state.z = resolved.z;
  } else if (location === 'overworld') {
    const wrapped = applyInfiniteSeaTreadmill(resolved.x, resolved.z);
    state.x = wrapped.x;
    state.z = wrapped.z;
    events.wrapDx = wrapped.wrapDx;
    events.wrapDz = wrapped.wrapDz;
  } else {
    state.x = resolved.x;
    state.z = resolved.z;
  }

  state.y += state.vy * dt;

  const groundY = groundHeightAt(state.x, state.z, location);
  const wasGrounded = state.grounded;
  if (state.y <= groundY) {
    state.y = groundY;
    if (!wasGrounded && state.vy < -3.5) {
      state.landTimer = 0.14;
      state.scaleX = 1.18;
      state.scaleY = 0.84;
      events.landed = true;
    }
    state.vy = 0;
    state.grounded = true;
  } else if (wasGrounded && state.y - groundY < 0.45 && state.vy <= 0) {
    state.y = groundY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.grounded = false;
  }

  const horizSpeed = Math.hypot(state.vx, state.vz);
  if (state.grounded && horizSpeed > 0.35 && state.dashTimer <= 0 && state.attackTimer <= 0) {
    state.gaitPhase = (state.gaitPhase + horizMoved * 2.55) % (Math.PI * 2);
    state.stepDistAccum += horizMoved;
    const stepSpacing = input.sprint ? 2.45 : 2.1;
    if (state.stepDistAccum >= stepSpacing) {
      state.stepDistAccum -= stepSpacing;
      events.footstep = true;
    }
  } else if (state.grounded && horizSpeed <= 0.35) {
    state.stepDistAccum = 0;
  }

  const springAlpha = 1 - Math.exp(-14 * dt);
  state.scaleX += (1 - state.scaleX) * springAlpha;
  state.scaleY += (1 - state.scaleY) * springAlpha;

  if (state.dashTimer > 0) {
    state.animState = 'dash';
  } else if (state.attackTimer > 0) {
    state.animState = 'attack';
  } else if (!state.grounded) {
    state.animState = state.vy > 0.5 ? 'jump' : 'fall';
  } else if (state.landTimer > 0) {
    state.animState = 'land';
  } else if (horizSpeed > 7.4) {
    state.animState = 'run';
  } else if (horizSpeed > 0.55) {
    state.animState = 'walk';
  } else {
    state.animState = 'idle';
  }

  return events;
}
