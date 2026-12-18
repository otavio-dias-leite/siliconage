import type {
  ChibiAnimState,
  MovementInput,
  PlayerState,
  SpriteDirection,
  StepEvents,
} from './types';

export const WORLD_PLAYABLE_RADIUS = 56;
export const WALK_SPEED = 5.4;
export const RUN_SPEED = 8.8;
export const DASH_SPEED = 17.5;
export const DASH_DURATION = 0.2;
export const DASH_COOLDOWN = 0.72;
export const GRAVITY = 28.0;
export const JUMP_VELOCITY = 10.6;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;
export const LAND_RECOVERY_TIME = 0.14;
export const ATTACK_DURATION = 0.34;
export const ATTACK_COMBO_WINDOW = 0.65;

const DIRECTIONS_CW: SpriteDirection[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

/**
 * Smooth, deterministic, gently undulating meadow terrain height function.
 * Completely flat & welcoming near spawn (0, 0), rolling gently into grassy hills farther out.
 */
export function groundHeightAt(x: number, z: number): number {
  const distSq = x * x + z * z;
  // Soft flat clearing of radius ~10m around spawn so the character stands crisp and level
  const clearingBlend = Math.min(1, Math.max(0, (Math.sqrt(distSq) - 7.5) / 14));
  const smoothClearing = clearingBlend * clearingBlend * (3 - 2 * clearingBlend);

  const gentleRolls =
    Math.sin(x * 0.055) * Math.cos(z * 0.05) * 1.15 +
    Math.sin((x + z) * 0.032 + 1.1) * 0.75 +
    Math.cos(x * 0.095 - z * 0.08) * 0.28;

  // Distant perimeter rim rises gently into rolling hills beyond the playable field
  const dist = Math.sqrt(distSq);
  const rimT = Math.max(0, (dist - (WORLD_PLAYABLE_RADIUS - 4)) / 28);
  const perimeterHills = rimT * rimT * (4.8 + Math.sin(Math.atan2(z, x) * 5) * 2.1);

  return gentleRolls * smoothClearing + perimeterHills;
}

/**
 * Computes which of the 8 illustrated 2D chibi directions to display
 * based on the character's world-space facing angle and the camera's azimuth.
 *
 * Convention:
 * - facingAngle = atan2(dx, dz): 0 = +Z, +PI/2 = +X, PI = -Z, -PI/2 = -X
 * - cameraYaw = atan2(camX - targetX, camZ - targetZ): direction FROM player TOWARD camera.
 *   When facingAngle === cameraYaw, the character faces directly toward the camera -> 'S' (Front)!
 */
export function resolveSpriteDirection(
  facingAngle: number,
  cameraYaw: number,
): SpriteDirection {
  // Relative angle: 0 means facing camera ('S'), +PI/2 means facing camera-right ('E'), PI means facing away ('N')
  let rel = facingAngle - cameraYaw;
  while (rel < 0) rel += Math.PI * 2;
  while (rel >= Math.PI * 2) rel -= Math.PI * 2;

  const sector = Math.round(rel / (Math.PI / 4)) % 8;
  return DIRECTIONS_CW[sector];
}

export function createInitialPlayerState(): PlayerState {
  const y = groundHeightAt(0, 0);
  return {
    x: 0,
    y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facingAngle: 0, // facing +Z directly toward the initial camera (front chibi showcase!)
    grounded: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    landTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirZ: 1,
    attackTimer: 0,
    attackDuration: ATTACK_DURATION,
    attackCombo: 0,
    attackComboResetTimer: 0,
    attackBufferTimer: 0,
    gaitPhase: 0,
    animTime: 0,
    scaleX: 1,
    scaleY: 1,
    speed: 0,
    animState: 'idle',
  };
}

/**
 * Steps player kinematics, jump buffering, coyote time, dash, 3-hit sword combo,
 * squash-and-stretch springs, and distance-synced gait phase in pure deterministic math.
 */
export function stepPlayerPhysics(
  state: PlayerState,
  input: MovementInput,
  cameraYaw: number,
  rawDt: number,
): StepEvents {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: StepEvents = {
    jumped: false,
    landed: false,
    dashed: false,
    attacked: false,
    footstep: false,
  };

  state.animTime += dt;
  state.dashCooldown = Math.max(0, state.dashCooldown - dt);
  state.landTimer = Math.max(0, state.landTimer - dt);
  state.attackComboResetTimer = Math.max(0, state.attackComboResetTimer - dt);

  if (input.jumpPressed) state.jumpBufferTimer = JUMP_BUFFER_TIME;
  else state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);

  if (input.attackPressed) state.attackBufferTimer = 0.14;
  else state.attackBufferTimer = Math.max(0, state.attackBufferTimer - dt);

  if (state.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Convert screen-relative movement input into world-space XZ using cameraYaw
  // Camera is located along (+sin(yaw), +cos(yaw)) from player, so:
  // Screen-right = (+cos(yaw), -sin(yaw))
  // Screen-up (away from camera) = (-sin(yaw), -cos(yaw))
  const sinY = Math.sin(cameraYaw);
  const cosY = Math.cos(cameraYaw);
  let wishX = input.moveX * cosY - input.moveZ * sinY;
  let wishZ = -input.moveX * sinY - input.moveZ * cosY;
  const wishMag = Math.hypot(wishX, wishZ);
  if (wishMag > 0.001) {
    const clamped = Math.min(1, wishMag);
    wishX = (wishX / wishMag) * clamped;
    wishZ = (wishZ / wishMag) * clamped;
  }

  // Trigger Dash (cancels end of attack, works grounded or mid-air)
  if (input.dashPressed && state.dashCooldown <= 0 && state.dashTimer <= 0) {
    state.dashTimer = DASH_DURATION;
    state.dashCooldown = DASH_COOLDOWN;
    state.attackTimer = 0;
    if (wishMag > 0.1) {
      state.dashDirX = wishX / Math.min(1, wishMag);
      state.dashDirZ = wishZ / Math.min(1, wishMag);
      state.facingAngle = Math.atan2(state.dashDirX, state.dashDirZ);
    } else {
      state.dashDirX = Math.sin(state.facingAngle);
      state.dashDirZ = Math.cos(state.facingAngle);
    }
    state.scaleX = 1.24;
    state.scaleY = 0.82;
    events.dashed = true;
  }

  // Trigger 3-Hit Sword Attack Combo
  if (state.attackBufferTimer > 0 && state.attackTimer <= 0.04 && state.dashTimer <= 0) {
    state.attackBufferTimer = 0;
    state.attackCombo = state.attackComboResetTimer > 0 ? (state.attackCombo % 3) + 1 : 1;
    state.attackDuration = state.attackCombo === 3 ? 0.4 : ATTACK_DURATION;
    state.attackTimer = state.attackDuration;
    state.attackComboResetTimer = ATTACK_COMBO_WINDOW + state.attackDuration;
    if (wishMag > 0.1) {
      state.facingAngle = Math.atan2(wishX, wishZ);
    }
    // Crisp forward lunge impulse during slash
    const lunge = state.attackCombo === 3 ? 5.6 : 3.2;
    state.vx = Math.sin(state.facingAngle) * lunge;
    state.vz = Math.cos(state.facingAngle) * lunge;
    state.scaleX = 1.14;
    state.scaleY = 0.9;
    events.attacked = true;
  }

  // Horizontal velocity update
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
    const accel = state.grounded ? 16 : 8.5;
    const blend = 1 - Math.exp(-accel * dt);
    state.vx += (targetVx - state.vx) * blend;
    state.vz += (targetVz - state.vz) * blend;

    if (wishMag > 0.1) {
      state.facingAngle = Math.atan2(wishX, wishZ);
    }
  }

  // Jump with coyote time & input buffering
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0 && state.dashTimer <= 0) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.attackTimer = 0;
    state.scaleX = 0.84;
    state.scaleY = 1.2;
    events.jumped = true;
  }

  // Variable jump height cut on early release
  if (!input.jumpHeld && state.vy > 3.5) {
    state.vy *= Math.pow(0.45, dt * 12);
  }

  // Gravity (reduced slightly during dash for crisp horizontal air-dash feel)
  if (state.dashTimer > 0) {
    state.vy = Math.max(state.vy, 0) * Math.exp(-12 * dt);
  } else {
    state.vy -= GRAVITY * dt;
  }

  // Integrate XZ & clamp softly to natural open meadow perimeter
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  const dist = Math.hypot(state.x, state.z);
  if (dist > WORLD_PLAYABLE_RADIUS) {
    const scale = WORLD_PLAYABLE_RADIUS / dist;
    state.x *= scale;
    state.z *= scale;
    // Cancel outward radial velocity component cleanly
    const nx = state.x / WORLD_PLAYABLE_RADIUS;
    const nz = state.z / WORLD_PLAYABLE_RADIUS;
    const outward = state.vx * nx + state.vz * nz;
    if (outward > 0) {
      state.vx -= nx * outward;
      state.vz -= nz * outward;
    }
  }

  // Integrate Y & snap to undulating terrain height
  const groundY = groundHeightAt(state.x, state.z);
  const wasGrounded = state.grounded;
  state.y += state.vy * dt;

  if (state.y <= groundY) {
    const impactSpeed = -state.vy;
    state.y = groundY;
    state.vy = 0;
    state.grounded = true;
    if (!wasGrounded && impactSpeed > 3.0) {
      state.landTimer = LAND_RECOVERY_TIME;
      state.scaleX = 1.22;
      state.scaleY = 0.78;
      events.landed = true;
    }
  } else if (wasGrounded && state.y - groundY <= 0.25 && state.vy <= 0) {
    // Stick smoothly to downhill grassy slopes without false falling frames
    state.y = groundY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.grounded = false;
  }

  // Distance-synced gait phase (never skates when decelerating!)
  state.speed = Math.hypot(state.vx, state.vz);
  if (state.grounded && state.speed > 0.35 && state.dashTimer <= 0 && state.attackTimer <= 0) {
    const prevSteps = Math.floor(state.gaitPhase / Math.PI);
    const strideFreq = state.speed > 6.6 ? 1.85 : 2.1;
    state.gaitPhase += state.speed * strideFreq * dt;
    const nextSteps = Math.floor(state.gaitPhase / Math.PI);
    if (nextSteps > prevSteps) {
      events.footstep = true;
    }
  }

  // Exponentially damp squash & stretch back to (1, 1)
  const springBlend = 1 - Math.exp(-15 * dt);
  state.scaleX += (1 - state.scaleX) * springBlend;
  state.scaleY += (1 - state.scaleY) * springBlend;

  // Determine 2D animation state cleanly
  let nextAnim: ChibiAnimState = 'idle';
  if (state.dashTimer > 0) {
    nextAnim = 'dash';
  } else if (state.attackTimer > 0) {
    nextAnim = 'attack';
  } else if (!state.grounded) {
    nextAnim = state.vy >= 0 ? 'jump' : 'fall';
  } else if (state.landTimer > 0 && state.speed < 2.2) {
    nextAnim = 'land';
  } else if (state.speed > 6.6) {
    nextAnim = 'run';
  } else if (state.speed > 0.45) {
    nextAnim = 'walk';
  }
  state.animState = nextAnim;

  return events;
}
