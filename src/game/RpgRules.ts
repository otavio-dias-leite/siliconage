import type { AbilityId, ItemDef } from './types';

export const ITEMS_CATALOG: Record<string, ItemDef> = {
  crimson_flask: {
    id: 'crimson_flask',
    name: 'Frasco Carmesim',
    category: 'consumable',
    description: 'Soro alquímico de nanorrobôs regeneradores. Restaura 360 de HP.',
    rarity: 'comum',
    healHp: 360,
    icon: 'hp_potion',
  },
  ether_vial: {
    id: 'ether_vial',
    name: 'Éter Silícico',
    category: 'consumable',
    description: 'Condensado de energia ciano pura. Restaura 180 de MP.',
    rarity: 'comum',
    healMp: 180,
    icon: 'mp_potion',
  },
  nano_crystal: {
    id: 'nano_crystal',
    name: 'Cristal de Silício',
    category: 'consumable',
    description: 'Restaura 220 HP e 120 MP simultaneamente e limpa fadiga.',
    rarity: 'raro',
    healHp: 220,
    healMp: 120,
    icon: 'nano_shard',
  },
  crimson_key: {
    id: 'crimson_key',
    name: 'Chave da Biblioteca',
    category: 'key',
    description: 'Chave rúnica de ferro negro que abre a Sala Secreta na Ala Oeste do Castelo Carmesim.',
    rarity: 'raro',
    icon: 'key',
  },
  crimson_blade: {
    id: 'crimson_blade',
    name: 'Espada do Juramento',
    category: 'weapon',
    description: 'Montante de aço negro forjado com filamentos de silício adormecidos.',
    rarity: 'comum',
    atkBonus: 48,
    icon: 'sword',
  },
  aether_greatsword: {
    id: 'aether_greatsword',
    name: 'Lâmina do Éter Ancestral',
    category: 'weapon',
    description: 'Espada lendária encontrada na Sala Secreta. Corta armaduras moleculares com luz ciano.',
    rarity: 'lendario',
    atkBonus: 92,
    mpBonus: 80,
    icon: 'sword',
  },
  obsidian_plate: {
    id: 'obsidian_plate',
    name: 'Armadura de Obsidiana',
    category: 'armor',
    description: 'Placas negras góticas revestidas com manto carmesim resistente a impactos.',
    rarity: 'comum',
    defBonus: 22,
    hpBonus: 120,
    icon: 'armor',
  },
  archon_carapace: {
    id: 'archon_carapace',
    name: 'Carapaça do Arconte',
    category: 'armor',
    description: 'Armadura forjada dos restos de Malakor, pulsando com barreiras silícicas.',
    rarity: 'lendario',
    defBonus: 46,
    hpBonus: 280,
    icon: 'armor',
  },
  dragon_sigil: {
    id: 'dragon_sigil',
    name: 'Selo do Dragão Silícico',
    category: 'relic',
    description: 'Relíquia ancestral da Sala Secreta. Permite invocar a Montaria Dracônica Silícica [V].',
    rarity: 'lendario',
    atkBonus: 20,
    defBonus: 15,
    mpBonus: 60,
    icon: 'relic',
  },
};

export interface PlayerStats {
  level: number;
  xp: number;
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  baseMp: number;
  equippedWeapon: string;
  equippedArmor: string;
  equippedRelic: string;
}

export interface ComputedStats {
  atk: number;
  def: number;
  maxHp: number;
  maxMp: number;
  xpToNext: number;
}

export function getXpForLevel(level: number): number {
  return Math.round(180 * Math.pow(level, 1.38));
}

export function computePlayerStats(stats: PlayerStats): ComputedStats {
  const weapon = ITEMS_CATALOG[stats.equippedWeapon];
  const armor = ITEMS_CATALOG[stats.equippedArmor];
  const relic = stats.equippedRelic ? ITEMS_CATALOG[stats.equippedRelic] : undefined;

  const levelScale = stats.level - 1;
  const atk =
    stats.baseAtk +
    levelScale * 6 +
    (weapon?.atkBonus || 0) +
    (relic?.atkBonus || 0);
  const def =
    stats.baseDef +
    levelScale * 3 +
    (armor?.defBonus || 0) +
    (relic?.defBonus || 0);
  const maxHp =
    stats.baseHp +
    levelScale * 40 +
    (armor?.hpBonus || 0) +
    (relic?.hpBonus || 0);
  const maxMp =
    stats.baseMp +
    levelScale * 18 +
    (weapon?.mpBonus || 0) +
    (relic?.mpBonus || 0);

  return {
    atk,
    def,
    maxHp,
    maxMp,
    xpToNext: getXpForLevel(stats.level),
  };
}

export function applyXpGain(
  level: number,
  xp: number,
  gain: number,
): { level: number; xp: number; leveledUp: boolean; levelsGained: number } {
  let curLevel = Math.max(1, level);
  let curXp = Math.max(0, xp) + Math.max(0, Math.round(gain));
  let levelsGained = 0;

  while (curLevel < 99 && curXp >= getXpForLevel(curLevel)) {
    curXp -= getXpForLevel(curLevel);
    curLevel += 1;
    levelsGained += 1;
  }

  return {
    level: curLevel,
    xp: curXp,
    leveledUp: levelsGained > 0,
    levelsGained,
  };
}

export interface DamageCalcInput {
  attackerAtk: number;
  defenderDef: number;
  comboStep: number;
  isHeavy: boolean;
  overdriveActive: boolean;
  shieldActive: boolean;
  isBlocking: boolean;
  isParryWindow: boolean;
  critRoll: number; // 0..1 deterministic for testing
}

export interface DamageCalcResult {
  damage: number;
  isCrit: boolean;
  parried: boolean;
  blocked: boolean;
}

export function calculateCombatDamage(input: DamageCalcInput): DamageCalcResult {
  if (input.isParryWindow) {
    return { damage: 0, isCrit: false, parried: true, blocked: false };
  }

  const comboMult = 1 + Math.min(2, Math.max(0, input.comboStep - 1)) * 0.22;
  const heavyMult = input.isHeavy ? 1.55 : 1.0;
  const overdriveMult = input.overdriveActive ? 1.45 : 1.0;
  const isCrit = input.critRoll >= 0.84;
  const critMult = isCrit ? 1.5 : 1.0;

  const raw = input.attackerAtk * comboMult * heavyMult * overdriveMult * critMult;
  const mitigation = 100 / (100 + Math.max(0, input.defenderDef) * 1.4);
  let finalDmg = raw * mitigation;

  if (input.shieldActive) {
    finalDmg *= 0.35;
  }

  let blocked = false;
  if (input.isBlocking) {
    finalDmg *= 0.25;
    blocked = true;
  }

  return {
    damage: Math.max(1, Math.round(finalDmg)),
    isCrit,
    parried: false,
    blocked,
  };
}

export function canCastAbility(
  mp: number,
  mpCost: number,
  cooldownRemaining: number,
): boolean {
  return mp >= mpCost && cooldownRemaining <= 0.001;
}

export function consumeItem(
  inventory: Record<string, number>,
  itemId: string,
  hp: number,
  maxHp: number,
  mp: number,
  maxMp: number,
): {
  used: boolean;
  inventory: Record<string, number>;
  hp: number;
  mp: number;
  message: string;
} {
  const count = inventory[itemId] || 0;
  const def = ITEMS_CATALOG[itemId];
  if (!def || def.category !== 'consumable' || count <= 0) {
    return {
      used: false,
      inventory,
      hp,
      mp,
      message: 'Item indisponível.',
    };
  }

  const nextHp = Math.min(maxHp, hp + (def.healHp || 0));
  const nextMp = Math.min(maxMp, mp + (def.healMp || 0));
  const nextInv = { ...inventory, [itemId]: count - 1 };

  return {
    used: true,
    inventory: nextInv,
    hp: nextHp,
    mp: nextMp,
    message: `${def.name} utilizado.`,
  };
}

export interface Aabb {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function resolveCircleAabbCollision(
  x: number,
  z: number,
  radius: number,
  boxes: Aabb[],
): { x: number; z: number; collided: boolean } {
  let rx = x;
  let rz = z;
  let collided = false;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      collided = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        // Inside AABB fallback: push to closest edge
        const dLeft = Math.abs(rx - b.minX);
        const dRight = Math.abs(b.maxX - rx);
        const dTop = Math.abs(rz - b.minZ);
        const dBottom = Math.abs(b.maxZ - rz);
        const minEdge = Math.min(dLeft, dRight, dTop, dBottom);
        if (minEdge === dLeft) rx = b.minX - radius;
        else if (minEdge === dRight) rx = b.maxX + radius;
        else if (minEdge === dTop) rz = b.minZ - radius;
        else rz = b.maxZ + radius;
      }
    }
  }

  return { x: rx, z: rz, collided };
}

export function createDefaultInventory(): Record<string, number> {
  return {
    crimson_flask: 5,
    ether_vial: 3,
    nano_crystal: 2,
    crimson_key: 1,
    crimson_blade: 1,
    obsidian_plate: 1,
  };
}

export const DEFAULT_ACTIVE_ABILITIES: AbilityId[] = [
  'enxame',
  'ruptura',
  'escudo',
  'distorcao',
];

export const ALL_ABILITIES_LIST: AbilityId[] = [
  'enxame',
  'ruptura',
  'escudo',
  'distorcao',
  'sobrecarga',
  'reconstrucao',
];
