import {
  isMirroredDirection8,
  mirrorDirection8,
  type Direction8,
} from './Direction8';
import { computeHandSocket } from './TilesetSlicer';
import type { ChibiAnimState, HeldItemId } from './types';

/**
 * Item de mão ≠ equipamento (correção do Otávio).
 *
 * Espada/arma/martelo/cajado/caneca/poção são ITENS DE MÃO: o sprite é só
 * o item (sem mão desenhada nele), renderizado como camada separada
 * sincronizada com a mão do player/NPC/remote — posição, rotação, direção
 * (8 lados + top-down) e animação (idle, andar, arco do ataque) acompanham
 * a mão, com o grip anchor do manifesto (AssetEntry.grip/gripAngle).
 * Trocar de item troca só esta camada.
 *
 * Equipamento é outra coisa: armadura, manto/capa e sela vestem no corpo.
 */

export type ItemClass = 'hand-item' | 'equipment';

export const HAND_ITEM_IDS: readonly HeldItemId[] = [
  'none',
  'gothic_sword',
  'silicon_blade',
  'forge_hammer',
  'silicon_staff',
  'mead_mug',
  'health_potion',
];

/** Equipamentos vestíveis (corpo), nunca camada de mão. */
export const EQUIPMENT_IDS: readonly string[] = [
  'gothic_plate',
  'armor',
  'armadura',
  'cape',
  'manto',
  'capa',
  'saddle',
  'sela',
];

export function classifyItem(id: string): ItemClass | null {
  if ((HAND_ITEM_IDS as readonly string[]).includes(id)) return 'hand-item';
  if (EQUIPMENT_IDS.includes(id)) return 'equipment';
  if (
    id.startsWith('weapon.') ||
    id.startsWith('hand-item.') ||
    id.startsWith('item.')
  ) {
    return 'hand-item';
  }
  if (id.startsWith('equipment.') || id.startsWith('equipamento.')) {
    return 'equipment';
  }
  return null;
}

export function isHandItem(id: string): boolean {
  return classifyItem(id) === 'hand-item';
}

export interface HandItemTransformInput {
  direction: Direction8;
  animState: ChibiAnimState;
  /** Sub-fase da passada 0..7 (sincroniza o balanço do braço). */
  animPhase8: number;
  animTime: number;
  attackCombo: number;
  /** 0..1 durante o ataque, -1 fora dele. */
  attackProgress: number;
  /** Grip normalizado do manifesto: onde a mão segura dentro do sprite. */
  grip: [number, number];
  /** Ângulo base do item no manifesto (rad), somado ao da mão. */
  gripAngle?: number;
  /** Escala de desenho do item (ItemCatalog.drawScale). */
  drawScale: number;
  /** Offset de repouso do item (ItemCatalog.baseRotOffset). */
  baseRotOffset?: number;
  /**
   * True quando o corpo NÃO foi espelhado no canvas (arte oeste própria):
   * a mão direita aparece do outro lado, então x/rotação espelham aqui.
   */
  mirroredHand?: boolean;
  /**
   * 'base' = mão do player base novo (braço mais longo, mão na altura do
   * quadril); 'catalog' = socket original dos NPCs do catálogo.
   */
  socketProfile?: 'base' | 'catalog';
}

/** Deslocamento da mão do player base em relação ao socket do catálogo. */
const BASE_HAND_OFFSET: Partial<Record<Direction8, { x: number; y: number }>> = {
  S: { x: 30, y: -56 },
  SE: { x: 32, y: -54 },
  E: { x: 8, y: -56 },
  NE: { x: 28, y: -54 },
  N: { x: 30, y: -56 },
};

export interface HandItemTransform {
  /** Posição da mão no espaço do composite (px, origem nos pés). */
  x: number;
  y: number;
  /** Rotação total do item: mão + arco do ataque + gripAngle + repouso. */
  rot: number;
  scale: number;
  zOrder: 'front' | 'back';
  /** Deslocamento p/ desenhar o sprite com o grip exatamente na mão. */
  drawOffsetX: number;
  drawOffsetY: number;
}

/**
 * Transform da camada do item sincronizada com a mão. O desenho é:
 * translate(x, y) -> rotate(rot) -> scale(scale) ->
 * drawImage(sprite, drawOffsetX * spriteSize, drawOffsetY * spriteSize),
 * com drawOffset = -grip, ou seja o ponto de pegada cai sobre a mão.
 */
export function handItemTransform(
  input: HandItemTransformInput,
): HandItemTransform {
  const socket = computeHandSocket(
    input.direction,
    input.animState,
    input.animPhase8,
    input.animTime,
    input.attackCombo,
    input.attackProgress,
  );
  const mirror = input.mirroredHand ? -1 : 1;
  const offset =
    input.socketProfile === 'base'
      ? (BASE_HAND_OFFSET[mirrorDirection8(input.direction)] ?? { x: 0, y: 0 })
      : { x: 0, y: 0 };
  const rot =
    mirror *
    (socket.rot + (input.baseRotOffset ?? 0) + (input.gripAngle ?? 0));
  return {
    x: mirror * (socket.x + offset.x),
    y: socket.y + offset.y,
    rot,
    scale: input.drawScale * socket.scale,
    zOrder: socket.zOrder,
    drawOffsetX: -input.grip[0],
    drawOffsetY: -input.grip[1],
  };
}

/**
 * Vista top-down: o item continua na mão (lado direito do corpo deitado)
 * e gira com o arco do ataque no plano do chão. Coordenadas no mesmo
 * espaço do composite (origem nos pés, -Y = frente do personagem).
 */
export function topDownHandItemTransform(input: {
  animState: ChibiAnimState;
  animPhase8: number;
  animTime: number;
  attackCombo: number;
  attackProgress: number;
  grip: [number, number];
  gripAngle?: number;
  drawScale: number;
  baseRotOffset?: number;
}): HandItemTransform {
  // De cima, a mão direita fica à direita do corpo e um pouco à frente;
  // o balanço da passada e o arco do ataque giram o item no plano.
  const isMoving =
    input.animState === 'walk' ||
    input.animState === 'run' ||
    input.animState === 'dash';
  const swing = isMoving
    ? Math.sin((input.animPhase8 / 8) * Math.PI * 2) * 0.35
    : Math.sin(input.animTime * 3.1) * 0.05;
  let rot = -0.5 + swing;
  let x = 62;
  let y = -150;
  if (input.animState === 'attack' && input.attackProgress >= 0) {
    const p = input.attackProgress;
    const arc =
      p < 0.22
        ? -1.3 * (p / 0.22)
        : p < 0.58
          ? -1.3 + 2.9 * ((p - 0.22) / 0.36)
          : 1.6 - 0.6 * ((p - 0.58) / 0.42);
    rot = arc * (input.attackCombo === 2 ? -0.88 : 1);
    x += 26 * Math.sin(Math.min(1, p * 1.35) * Math.PI);
    y -= 30 * Math.sin(p * Math.PI);
  }
  return {
    x,
    y,
    rot: rot + (input.baseRotOffset ?? 0) + (input.gripAngle ?? 0),
    scale: input.drawScale,
    zOrder: 'front',
    drawOffsetX: -input.grip[0],
    drawOffsetY: -input.grip[1],
  };
}

/**
 * O renderer não espelha o canvas inteiro: nas direções do oeste
 * (SW/W/NW) a mão direita aparece do lado esquerdo da arte — própria ou
 * espelhada do leste — então a camada do item espelha x/rotação.
 */
export function handNeedsMirror(direction: Direction8): boolean {
  return isMirroredDirection8(direction);
}
