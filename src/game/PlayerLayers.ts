import {
  BASE_MANNEQUIN_WALK_FRAMES,
  PLAYER_WALK_FRAMES,
  type SpriteRef,
} from './catalog/assets';
import { walkFrame3Index, type Direction8 } from './Direction8';
import type { ChibiAnimState } from './types';

/**
 * Sistema de camadas do personagem (docs/CAMADAS.md).
 *
 * Tudo é camada separada sobre os MESMOS eixos (célula, centro simétrico,
 * linha dos pés) e a MESMA animação 1x3 por direção:
 *  - `base`: o corpo (player base de camisa/calça; no criador, a base
 *    sem nada/manequim recebe olhos, boca, cabelo, pele e roupas);
 *  - `cape`/`armor`: equipamento vestível (objetos próprios, ainda
 *    desligados no render — ligar depois sem refazer a base);
 *  - `hand-item`: espada etc., sprite só do item, sincronizado com a mão.
 *
 * Ordem de desenho (z): capa atrás -> item de mão atrás (costas) ->
 * base -> armadura -> item de mão na frente.
 */
export type PlayerLayerId = 'cape' | 'hand-item-back' | 'base' | 'armor' | 'hand-item-front';

export interface PlayerLayer {
  id: PlayerLayerId;
  /** Ligada no render atual? Armadura/capa aguardam a arte em camadas. */
  enabled: boolean;
}

export const PLAYER_LAYERS: readonly PlayerLayer[] = [
  { id: 'cape', enabled: false },
  { id: 'hand-item-back', enabled: false },
  { id: 'base', enabled: true },
  { id: 'armor', enabled: false },
  { id: 'hand-item-front', enabled: false },
];

export function isLayerEnabled(id: PlayerLayerId): boolean {
  return PLAYER_LAYERS.some((layer) => layer.id === id && layer.enabled);
}

const MOVING: ReadonlySet<ChibiAnimState> = new Set(['walk', 'run', 'dash']);

/**
 * Frame da camada base: andando = ciclo 1x3 passo/meio/passo/meio;
 * parado (idle/ataque/etc.) = frame do meio. Direções do oeste já vêm
 * com flipX do manifesto (SW/W/NW espelham SE/E/NE).
 */
export function playerBaseFrameRef(
  direction: Direction8,
  animState: ChibiAnimState,
  gaitPhase: number,
): SpriteRef {
  const frames = PLAYER_WALK_FRAMES[direction];
  if (!MOVING.has(animState)) return frames[1];
  return frames[walkFrame3Index(gaitPhase)];
}

/** Idem para a base sem nada (manequim do criador em camadas). */
export function baseMannequinFrameRef(
  direction: Direction8,
  animState: ChibiAnimState,
  gaitPhase: number,
): SpriteRef {
  const frames = BASE_MANNEQUIN_WALK_FRAMES[direction];
  if (!MOVING.has(animState)) return frames[1];
  return frames[walkFrame3Index(gaitPhase)];
}
