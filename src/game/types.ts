export type GamePhase = 'title' | 'playing' | 'paused';

/**
 * 8-direction compass facing relative to the active 3D camera.
 * Matches the 8-direction chibi turnaround:
 * S  = facing directly toward the camera (front)
 * SE = front-right 3/4
 * E  = right profile
 * NE = back-right 3/4
 * N  = facing directly away from the camera (back, crimson cape & crest)
 * NW = back-left 3/4
 * W  = left profile
 * SW = front-left 3/4
 */
export type SpriteDirection = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ChibiAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'dash'
  | 'attack';

export type CameraPreset = 'standard' | 'close' | 'overview';

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** World-space facing angle in radians (0 = +Z toward default camera, PI/2 = +X right) */
  facingAngle: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  landTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  attackTimer: number;
  attackDuration: number;
  attackCombo: number;
  attackComboResetTimer: number;
  attackBufferTimer: number;
  /** Distance-synced walk/run gait cycle phase in radians */
  gaitPhase: number;
  /** Continuous animation clock for idle breathing, cape physics & blinks */
  animTime: number;
  /** Smooth 2D squash & stretch multipliers */
  scaleX: number;
  scaleY: number;
  /** Current horizontal speed magnitude */
  speed: number;
  /** Current 2D animation state */
  animState: ChibiAnimState;
}

export interface MovementInput {
  moveX: number; // screen-right (-1..1)
  moveZ: number; // screen-forward (-1..1, +1 = away from camera / up on screen)
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  attackPressed: boolean;
}

export interface StepEvents {
  jumped: boolean;
  landed: boolean;
  dashed: boolean;
  attacked: boolean;
  footstep: boolean;
}

export interface HudState {
  phase: GamePhase;
  zoneName: string;
  animState: ChibiAnimState;
  direction: SpriteDirection;
  cameraPreset: CameraPreset;
  muted: boolean;
  dashReadyPct: number;
  playerX: number;
  playerZ: number;
}
