import type { SpriteDirection } from './types';

/**
 * Direção 8 vias (módulo puro, sem THREE/DOM).
 *
 * Convenção do jogo: `facingAngle` 0 = virado para +Z (sul, de frente para a
 * câmera padrão), π/2 = +X (leste), π = -Z (norte, de costas), -π/2 = -X
 * (oeste). O vetor "para frente" é sempre (sin(a), cos(a)) em (x, z).
 *
 * `Direction8` é o mesmo conjunto de `SpriteDirection` (types.ts) e do
 * manifesto de arte (catalog/assets.ts): S, SE, E, NE, N, NW, W, SW.
 */
export type Direction8 = SpriteDirection;

/** Ordem horária a partir do sul, em setores de 45°. */
export const DIRECTIONS8: readonly Direction8[] = [
  'S',
  'SE',
  'E',
  'NE',
  'N',
  'NW',
  'W',
  'SW',
];

const SECTOR = Math.PI / 4;

export function normalizeAngle8(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Ângulo -> Direction8. Com `cameraYaw`, a direção é relativa à câmera
 * (o que o jogador vê: andar "para a tela" = 'S'/frente, costas = 'N').
 * Sem câmera (yaw 0), é a direção absoluta no mundo.
 */
export function direction8FromAngle(
  facingAngle: number,
  cameraYaw = 0,
): Direction8 {
  const rel = normalizeAngle8(facingAngle - cameraYaw);
  const sector = Math.round(rel / SECTOR);
  const wrapped = ((sector % 8) + 8) % 8;
  return DIRECTIONS8[wrapped];
}

/** Ângulo central (absoluto, yaw 0) de cada direção. */
export function angleForDirection8(dir: Direction8): number {
  return DIRECTIONS8.indexOf(dir) * SECTOR;
}

/** Vetor unitário (x, z) para onde a direção aponta no mundo. */
export function vectorForDirection8(dir: Direction8): { x: number; z: number } {
  const a = angleForDirection8(dir);
  return { x: Math.sin(a), z: Math.cos(a) };
}

/**
 * Direções do lado oeste são o espelho das do leste: folhas desenhadas só
 * com S/SE/E/NE/N reaproveitam SE/E/NE espelhadas para SW/W/NW.
 */
export function isMirroredDirection8(dir: Direction8): boolean {
  return dir === 'SW' || dir === 'W' || dir === 'NW';
}

/** Parceira espelhada (E<->W, SE<->SW, NE<->NW; S e N são elas mesmas). */
export function mirrorDirection8(dir: Direction8): Direction8 {
  switch (dir) {
    case 'E':
      return 'W';
    case 'W':
      return 'E';
    case 'SE':
      return 'SW';
    case 'SW':
      return 'SE';
    case 'NE':
      return 'NW';
    case 'NW':
      return 'NE';
    default:
      return dir;
  }
}

/**
 * Rotação Y (rad) para deitar um sprite no chão na visão top-down, de modo
 * que o "topo" da arte (cabeça) aponte para onde o ser está virado.
 * Pressupõe geometria plana com o topo da textura voltado para -Z
 * (PlaneGeometry com rotateX(-π/2), ou mesh com rotation.order 'YXZ' e
 * rotation.x = -π/2). São as "8 superiores": uma por Direction8.
 */
export function topDownYawForAngle(facingAngle: number): number {
  return Math.PI + facingAngle;
}

export function topDownYawForDirection8(dir: Direction8): number {
  return topDownYawForAngle(angleForDirection8(dir));
}

/** Frame de caminhada a partir da fase da passada (gaitPhase em rad). */
export function walkFrameIndex(gaitPhase: number, frameCount: number): number {
  if (frameCount <= 1) return 0;
  const norm = ((gaitPhase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.floor((norm / (Math.PI * 2)) * frameCount) % frameCount;
}

/**
 * Padrão 1x3 do Otávio (passo / meio / passo): o ciclo passa pelo meio
 * na ida e na volta — 0 -> 1 -> 2 -> 1 — sem pular de um passo direto
 * para o outro. Parado/idle usa sempre o frame do meio (1).
 */
export const WALK3_CYCLE: readonly number[] = [0, 1, 2, 1];

export function walkFrame3Index(gaitPhase: number): number {
  const norm = ((gaitPhase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const quarter = Math.floor((norm / (Math.PI * 2)) * WALK3_CYCLE.length);
  return WALK3_CYCLE[quarter % WALK3_CYCLE.length];
}

/** Padrão 8 frames: ciclo completo da passada, um frame por oitavo. */
export function walkFrame8Index(gaitPhase: number): number {
  return walkFrameIndex(gaitPhase, 8);
}

/**
 * Direção com histerese: mantém a direção anterior até o ângulo passar
 * da borda do setor por `marginRad` — andar na diagonal limítrofe não
 * pisca entre duas direções a cada frame. Transição continua rápida
 * (margem pequena, ~4°), só estável.
 */
export function direction8WithHysteresis(
  facingAngle: number,
  cameraYaw: number,
  previous: Direction8 | null,
  marginRad = 0.07,
): Direction8 {
  const next = direction8FromAngle(facingAngle, cameraYaw);
  if (!previous || previous === next) return next;
  const rel = normalizeAngle8(facingAngle - cameraYaw);
  const prevCenter = angleForDirection8(previous);
  const distFromPrev = Math.abs(normalizeAngle8(rel - prevCenter));
  // Só troca quando saiu do setor anterior + margem.
  return distFromPrev > SECTOR / 2 + marginRad ? next : previous;
}
