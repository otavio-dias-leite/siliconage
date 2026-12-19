import type { Criatura, Equipment } from './entities';

/** Montaria: sela equipada na criatura permite montar e comandar. */
export interface MountState {
  riderId: string | null;
  creatureId: string;
  /** Direção comandada pelo cavaleiro (-1..1) e velocidade. */
  commandX: number; commandZ: number; speed: number;
}

export function canMount(creature: Criatura, equipment: Equipment[]): boolean {
  return creature.mountable
    && equipment.some((e) => e.ability.id === 'montar' && creature.equippedEquipmentIds.includes(e.id));
}

export function mount(riderId: string, creature: Criatura, equipment: Equipment[]): MountState {
  if (!canMount(creature, equipment)) {
    throw new Error(`${creature.name} precisa de uma sela equipada para ser montado.`);
  }
  return { riderId, creatureId: creature.id, commandX: 0, commandZ: 0, speed: 0 };
}

export function commandMount(state: MountState, x: number, z: number, sprint = false): MountState {
  const len = Math.hypot(x, z) || 1;
  const clamped = Math.min(1, Math.hypot(x, z));
  return {
    ...state,
    commandX: (x / len) * clamped,
    commandZ: (z / len) * clamped,
    speed: clamped * (sprint ? 14 : 8),
  };
}
export function dismount(state: MountState): MountState {
  return { ...state, riderId: null, commandX: 0, commandZ: 0, speed: 0 };
}
