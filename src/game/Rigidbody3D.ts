/**
 * Rigidbody 3D do player: corpo rígido com cápsula, gravidade e colisão
 * com o chão. Independente da animação (rig) e da câmera — a animação só
 * lê a velocidade/estado, nunca move o corpo.
 */
export interface Rigidbody3DState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
}

/** Raio/altura da cápsula do player chibi SD (unidades do mundo). */
export const PLAYER_CAPSULE = { radius: 0.42, height: 2.6 } as const;

export const RIGIDBODY_GRAVITY = 28.0;

/**
 * Integra a vertical do rigidbody: gravidade, queda e pouso no chão.
 * `snapDistance` cola o corpo em degraus baixos sem quicar.
 * Retorna a velocidade vertical de impacto (<= 0) quando pousa.
 */
export function stepRigidbodyVertical(
  body: Rigidbody3DState,
  groundY: number,
  dt: number,
  snapDistance = 0.45,
): { landedImpactVy: number | null } {
  const wasGrounded = body.grounded;
  body.vy -= RIGIDBODY_GRAVITY * dt;
  body.y += body.vy * dt;
  if (body.y <= groundY) {
    const impactVy = wasGrounded ? null : body.vy;
    body.y = groundY;
    body.vy = 0;
    body.grounded = true;
    return { landedImpactVy: impactVy };
  }
  if (wasGrounded && body.y - groundY < snapDistance && body.vy <= 0) {
    body.y = groundY;
    body.vy = 0;
    body.grounded = true;
    return { landedImpactVy: null };
  }
  body.grounded = false;
  return { landedImpactVy: null };
}

/** Impulso vertical (pulo): só velocidade, sem tocar animação/câmera. */
export function applyJumpImpulse(body: Rigidbody3DState, velocity: number): void {
  body.vy = velocity;
  body.grounded = false;
}
