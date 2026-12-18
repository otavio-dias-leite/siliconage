import type { HeldItemId, WeaponId } from './types';

export interface HeldItemSpec {
  id: HeldItemId;
  name: string;
  category: 'weapon' | 'consumable' | 'empty';
  price: number;
  damage: number;
  reach: number;
  healAmount: number;
  description: string;
  /** Normalized grip anchor (0..1) inside the item's sliced sprite so handle locks 100% onto hand! */
  gripX: number;
  gripY: number;
  /** Visual draw scale inside the 512px Chibi composite canvas */
  drawScale: number;
  /** Base rest angle offset (radians) so blade/hammer/mug aligns naturally with the hand */
  baseRotOffset: number;
  accentHex: string;
}

export const HELD_ITEMS: Record<HeldItemId, HeldItemSpec> = {
  none: {
    id: 'none',
    name: 'Mãos Vazias',
    category: 'empty',
    price: 0,
    damage: 1.0,
    reach: 2.6,
    healAmount: 0,
    description: 'Combate desarmado ágil.',
    gripX: 0.5,
    gripY: 0.5,
    drawScale: 0.4,
    baseRotOffset: 0,
    accentHex: '#a8a29e',
  },
  gothic_sword: {
    id: 'gothic_sword',
    name: 'Espada Gótica',
    category: 'weapon',
    price: 0,
    damage: 1.6,
    reach: 3.6,
    healAmount: 0,
    description: 'Lâmina de aço escuro temperada com veios carmesim.',
    gripX: 0.2,
    gripY: 0.82,
    drawScale: 0.54,
    baseRotOffset: 0.14,
    accentHex: '#ef4444',
  },
  silicon_blade: {
    id: 'silicon_blade',
    name: 'Lâmina Silícica',
    category: 'weapon',
    price: 60,
    damage: 2.3,
    reach: 3.9,
    healAmount: 0,
    description: 'Katana ancestral infundida com nanorrobôs de silício ciano.',
    gripX: 0.2,
    gripY: 0.82,
    drawScale: 0.56,
    baseRotOffset: 0.12,
    accentHex: '#22d3ee',
  },
  forge_hammer: {
    id: 'forge_hammer',
    name: 'Martelo de Forja',
    category: 'weapon',
    price: 85,
    damage: 2.9,
    reach: 3.6,
    healAmount: 0,
    description: 'Martelo pesado de Hilda com runas silícicas de impacto.',
    gripX: 0.22,
    gripY: 0.82,
    drawScale: 0.55,
    baseRotOffset: 0.18,
    accentHex: '#f97316',
  },
  silicon_staff: {
    id: 'silicon_staff',
    name: 'Cajado de Silício',
    category: 'weapon',
    price: 95,
    damage: 2.1,
    reach: 4.5,
    healAmount: 0,
    description: 'Cajado arcano com núcleo cristalino de longo alcance.',
    gripX: 0.28,
    gripY: 0.72,
    drawScale: 0.62,
    baseRotOffset: 0.08,
    accentHex: '#38bdf8',
  },
  mead_mug: {
    id: 'mead_mug',
    name: 'Caneca de Hidromel',
    category: 'consumable',
    price: 15,
    damage: 0.8,
    reach: 2.4,
    healAmount: 35,
    description: 'Hidromel gelado da Taverna. Beber restaura +35 HP.',
    gripX: 0.26,
    gripY: 0.6,
    drawScale: 0.34,
    baseRotOffset: -0.1,
    accentHex: '#fbbf24',
  },
  health_potion: {
    id: 'health_potion',
    name: 'Poção de Vida',
    category: 'consumable',
    price: 25,
    damage: 0.8,
    reach: 2.4,
    healAmount: 65,
    description: 'Elixir alquímico de Orin. Usar restaura +65 HP.',
    gripX: 0.42,
    gripY: 0.66,
    drawScale: 0.32,
    baseRotOffset: -0.05,
    accentHex: '#f43f5e',
  },
};

export const HELD_ITEM_ORDER: HeldItemId[] = [
  'none',
  'gothic_sword',
  'silicon_blade',
  'forge_hammer',
  'silicon_staff',
  'mead_mug',
  'health_potion',
];

export const ARMOR_SHOP_PRICE = 50;

/** Maps any extended in-world held item to the Firestore-allowed cloud weapon enum */
export function toCloudWeaponId(item: HeldItemId): WeaponId {
  if (item === 'silicon_blade' || item === 'silicon_staff') return 'silicon_blade';
  if (item === 'gothic_sword' || item === 'forge_hammer') return 'gothic_sword';
  return 'none';
}
