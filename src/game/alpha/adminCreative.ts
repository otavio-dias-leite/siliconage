import type { Criatura } from './entities';
import { HORSE, makeTree } from './entities';
import type { ElementType } from './elements';
import { GroundGrid, type GroundLevel } from './worldGrid';

/**
 * Modo Admin Criativo (Alpha 1.0): alterar chão, adicionar/mudar criaturas,
 * geradores de criatura e árvores. Reducer puro e testável; a UI dispara
 * comandos e o estado pode ser persistido (localStorage/Firestore admin).
 */
export interface CreatureSpawner {
  id: string; species: string; gx: number; gz: number;
  intervalSec: number; maxAlive: number; element: ElementType;
}
export interface CreativeState {
  ground: Array<{ gx: number; gz: number; level: GroundLevel; element: ElementType }>;
  creatures: Criatura[];
  spawners: CreatureSpawner[];
}
export const emptyCreativeState = (): CreativeState => ({ ground: [], creatures: [], spawners: [] });

export type CreativeCommand =
  | { type: 'setGround'; gx: number; gz: number; level: GroundLevel; element: ElementType }
  | { type: 'addCreature'; species: string; element: ElementType; id: string }
  | { type: 'addTree'; element: ElementType; id: string }
  | { type: 'editCreature'; id: string; vida?: number; element?: ElementType; name?: string }
  | { type: 'removeCreature'; id: string }
  | { type: 'addSpawner'; spawner: CreatureSpawner }
  | { type: 'removeSpawner'; id: string };

const SPECIES: Record<string, (id: string, element: ElementType) => Criatura> = {
  cavalo: (id, element) => ({ ...HORSE, id, element }),
  slime: (id, element) => ({
    ...HORSE, id, element, name: 'Slime', species: 'slime', spriteKey: 'creatures.slime',
    habitat: 'pradaria', aiState: 'habitat', craftDrops: ['gelatina'], mountable: false,
    stats: { vida: 25, vidaMax: 25, inteligencia: 1, forca: 3, agilidade: 4, destreza: 2 },
  }),
  lobo: (id, element) => ({
    ...HORSE, id, element, name: 'Lobo', species: 'lobo', spriteKey: 'creatures.lobo',
    habitat: 'floresta', aiState: 'cacando', craftDrops: ['carne', 'couro'], mountable: false,
  }),
  galinha: (id, element) => ({
    ...HORSE, id, element, name: 'Galinha', species: 'galinha', spriteKey: 'creatures.galinha',
    habitat: 'vila', aiState: 'pastando', craftDrops: ['carne', 'ovo', 'pena'], mountable: false,
  }),
};

export function applyCreativeCommand(state: CreativeState, cmd: CreativeCommand): CreativeState {
  switch (cmd.type) {
    case 'setGround': {
      const ground = state.ground.filter((b) => !(b.gx === cmd.gx && b.gz === cmd.gz));
      ground.push({ gx: cmd.gx, gz: cmd.gz, level: cmd.level, element: cmd.element });
      return { ...state, ground };
    }
    case 'addCreature': {
      const make = SPECIES[cmd.species];
      if (!make) throw new Error(`Espécie desconhecida: ${cmd.species}`);
      return { ...state, creatures: [...state.creatures, make(cmd.id, cmd.element)] };
    }
    case 'addTree':
      return { ...state, creatures: [...state.creatures, makeTree(cmd.element, cmd.id)] };
    case 'editCreature':
      return {
        ...state,
        creatures: state.creatures.map((c) => c.id !== cmd.id ? c : {
          ...c,
          ...(cmd.element ? { element: cmd.element } : {}),
          ...(cmd.name ? { name: cmd.name } : {}),
          stats: cmd.vida != null ? { ...c.stats, vida: cmd.vida, vidaMax: Math.max(c.stats.vidaMax, cmd.vida) } : c.stats,
        }),
      };
    case 'removeCreature':
      return { ...state, creatures: state.creatures.filter((c) => c.id !== cmd.id) };
    case 'addSpawner':
      return { ...state, spawners: [...state.spawners, cmd.spawner] };
    case 'removeSpawner':
      return { ...state, spawners: state.spawners.filter((s) => s.id !== cmd.id) };
  }
}

/** Aplica o chão editado sobre uma grade gerada. */
export function gridWithEdits(base: GroundGrid, state: CreativeState): GroundGrid {
  for (const b of state.ground) base.set(b);
  return base;
}

const STORAGE_KEY = 'siliconage.alpha1.creative';
export function saveCreativeState(state: CreativeState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* sem storage */ }
}
export function loadCreativeState(): CreativeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...emptyCreativeState(), ...JSON.parse(raw) };
  } catch { /* corrompido: começa limpo */ }
  return emptyCreativeState();
}
