import { getAsset, type GroupId } from './catalog/assets';
import { interiorGroupFor } from './Groups';
import type { LocationId } from './types';

/**
 * Decoração: tipo de objeto 2D (bancada de bar, banco, mesa, bigorna,
 * árvore, pedra, cerca, baú, barril...) com DURAÇÃO, não vida
 * (correção do Otávio). Decoração NÃO é ser vivo: não entra no sistema
 * de vivos (sem HP de vivo, sem IA, sem hostilidade própria) — tem
 * durability/maxDurability, quebra (achata/escurece/some no render),
 * dropa material e se repara/respawna depois de um tempo.
 *
 * Módulo puro (sem THREE/DOM): o render fica em DecorationSystem.ts e
 * nas árvores alpha do AlphaWorldSystem. Durabilidade/drop não são
 * persistidos (save/presença/chat/lease não mudam).
 */

export interface DecorationDrop {
  madeira: number;
  pedra: number;
  cristal: number;
  gold: number;
  xp: number;
}

export interface DecorationState {
  /** Id único da instância no mundo (ex.: 'tavern:banco:0'). */
  instanceId: string;
  /** Asset do catálogo (kind 'decoration'). */
  assetId: string;
  label: string;
  group: GroupId;
  location: LocationId;
  x: number;
  z: number;
  durability: number;
  maxDurability: number;
  broken: boolean;
  /** Instante (ms) do reparo/respawn; 0 = não está quebrada. */
  repairAtMs: number;
  lastHitAtMs: number;
}

export interface DecorationDamageResult {
  damageDealt: number;
  /** True só no golpe que quebra. */
  broke: boolean;
  durabilityLeft: number;
  drop: DecorationDrop;
}

export const EMPTY_DROP: DecorationDrop = {
  madeira: 0, pedra: 0, cristal: 0, gold: 0, xp: 0,
};

/** Tempo até a decoração quebrada se reparar/respawnar. */
export const DECORATION_REPAIR_MS = 45_000;

/**
 * Durabilidade padrão por asset: árvore/pedra aguentam mais que banco/
 * caixa/caneca. Casamento por trecho do id (ids prop.* estáveis).
 */
export function durabilityForAsset(assetId: string): number {
  if (/arvore/.test(assetId)) return 18;
  if (/pedra|forja|bigorna|ponte/.test(assetId)) return 24;
  if (/bancada|prateleira|cama|cerca|escada/.test(assetId)) return 14;
  if (/bau|mesa|tronco|barril/.test(assetId)) return 10;
  if (/cristal/.test(assetId)) return 8;
  if (/caneca|frasco|cogumelo|lanterna|tocha|fogueira/.test(assetId)) return 4;
  return 8; // banco, caixa e afins
}

/** Material que a decoração dropa ao quebrar. */
export function dropForDecoration(assetId: string): DecorationDrop {
  if (/arvore|tronco/.test(assetId)) return { ...EMPTY_DROP, madeira: 3, xp: 6 };
  if (/pedra/.test(assetId)) return { ...EMPTY_DROP, pedra: 3, xp: 6 };
  if (/cristal/.test(assetId)) return { ...EMPTY_DROP, cristal: 2, xp: 10 };
  if (/bau-ouro/.test(assetId)) return { ...EMPTY_DROP, gold: 60, xp: 15 };
  if (/bau/.test(assetId)) return { ...EMPTY_DROP, gold: 30, xp: 10 };
  if (/bigorna|forja/.test(assetId)) return { ...EMPTY_DROP, pedra: 2, gold: 10, xp: 8 };
  if (/cogumelo/.test(assetId)) return { ...EMPTY_DROP, xp: 4 };
  if (/caneca|frasco/.test(assetId)) return { ...EMPTY_DROP, xp: 2 };
  if (/weapon\./.test(assetId)) return { ...EMPTY_DROP, gold: 15, xp: 8 };
  // Madeira de gente: banco, caixa, barril, bancada, mesa, cama, cerca...
  return { ...EMPTY_DROP, madeira: 2, xp: 4 };
}

export function createDecoration(spec: {
  instanceId: string;
  assetId: string;
  location: LocationId;
  x: number;
  z: number;
  /** Sobrescreve o grupo do catálogo (ex.: barril dentro da taverna). */
  group?: GroupId;
  maxDurability?: number;
}): DecorationState {
  const entry = getAsset(spec.assetId);
  const max = Math.max(
    1,
    Math.round(spec.maxDurability ?? durabilityForAsset(spec.assetId)),
  );
  return {
    instanceId: spec.instanceId,
    assetId: spec.assetId,
    label: entry?.label ?? spec.assetId,
    group: spec.group ?? entry?.group ?? 'neutro',
    location: spec.location,
    x: spec.x,
    z: spec.z,
    durability: max,
    maxDurability: max,
    broken: false,
    repairAtMs: 0,
    lastHitAtMs: 0,
  };
}

/**
 * Aplica dano à duração. Quebrada não recebe mais dano nem quebra duas
 * vezes; o drop só sai no golpe que quebra.
 */
export function damageDecoration(
  state: DecorationState,
  amount: number,
  nowMs: number,
  repairMs: number = DECORATION_REPAIR_MS,
): DecorationDamageResult {
  if (state.broken || amount <= 0) {
    return {
      damageDealt: 0,
      broke: false,
      durabilityLeft: state.durability,
      drop: { ...EMPTY_DROP },
    };
  }
  const dealt = Math.min(state.durability, amount);
  state.durability -= dealt;
  state.lastHitAtMs = nowMs;
  let broke = false;
  let drop = { ...EMPTY_DROP };
  if (state.durability <= 0) {
    state.durability = 0;
    state.broken = true;
    broke = true;
    state.repairAtMs = nowMs + Math.max(0, repairMs);
    drop = dropForDecoration(state.assetId);
  }
  return { damageDealt: dealt, broke, durabilityLeft: state.durability, drop };
}

/**
 * Avança o relógio: quebrada e com o tempo de reparo vencido, volta
 * inteira (durabilidade cheia). Retorna true no frame do reparo.
 */
export function tickDecoration(state: DecorationState, nowMs: number): boolean {
  if (!state.broken) return false;
  if (state.repairAtMs > 0 && nowMs >= state.repairAtMs) {
    state.broken = false;
    state.durability = state.maxDurability;
    state.repairAtMs = 0;
    return true;
  }
  return false;
}

/** Fração de duração restante (1 = inteira, 0 = quebrada) p/ o render. */
export function durabilityFraction(state: DecorationState): number {
  return state.maxDurability > 0 ? state.durability / state.maxDurability : 0;
}

// ------------------------------------------------------- interiores 2D ----

/**
 * Decoração de cada interior (itens 2D com duração e grupo do dono do
 * interior): taverna/bar com bancada, bancos, mesas, barris e
 * prateleira de canecas; ferraria com bigorna, forja, bancada e
 * prateleira de armas (sprites weapon.* como decoração de parede);
 * alquimista com bancada/frascos; casa e veículos afins.
 * dx/dz relativos ao centro do pocket; w/h = tamanho do sprite.
 */
export interface InteriorDecorationSpec {
  assetId: string;
  dx: number;
  dz: number;
  w: number;
  h: number;
}

export const INTERIOR_DECORATIONS: Record<string, InteriorDecorationSpec[]> = {
  tavern: [
    { assetId: 'decoration.bancada-bar', dx: 0, dz: -3.1, w: 8.6, h: 3.4 },
    { assetId: 'decoration.banco', dx: -3.2, dz: -0.6, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: -1.1, dz: -0.6, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: 1.1, dz: -0.6, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: 3.2, dz: -0.6, w: 1.5, h: 1.7 },
    { assetId: 'decoration.mesa', dx: -6.4, dz: 2.6, w: 2.6, h: 1.9 },
    { assetId: 'decoration.mesa', dx: 6.4, dz: 2.6, w: 2.6, h: 1.9 },
    { assetId: 'decoration.banco', dx: -6.4, dz: 4.4, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: 6.4, dz: 4.4, w: 1.5, h: 1.7 },
    { assetId: 'prop.barril', dx: -8.6, dz: -3.4, w: 1.7, h: 1.7 },
    { assetId: 'prop.barril', dx: 8.6, dz: -3.4, w: 1.7, h: 1.7 },
    { assetId: 'decoration.prateleira', dx: -8.2, dz: -5.6, w: 2.6, h: 2.8 },
    { assetId: 'decoration.caneca', dx: -5.4, dz: 1.4, w: 0.8, h: 0.9 },
    { assetId: 'prop.lanterna', dx: 8.2, dz: -5.6, w: 1.2, h: 1.6 },
  ],
  blacksmith: [
    { assetId: 'decoration.forja', dx: -5.6, dz: -4.4, w: 3.2, h: 3.4 },
    { assetId: 'decoration.bigorna', dx: -2.6, dz: -2.2, w: 2.2, h: 1.9 },
    { assetId: 'decoration.bancada-bar', dx: 3.4, dz: -4.6, w: 5.2, h: 2.6 },
    { assetId: 'decoration.prateleira', dx: 7.2, dz: -5.2, w: 2.6, h: 2.8 },
    { assetId: 'weapon.espada', dx: -7.6, dz: -5.4, w: 1.6, h: 1.6 },
    { assetId: 'weapon.martelo', dx: 0.4, dz: -5.6, w: 1.6, h: 1.6 },
    { assetId: 'weapon.machado', dx: 6.2, dz: -1.8, w: 1.7, h: 1.7 },
    { assetId: 'prop.caixa', dx: 6.8, dz: 2.8, w: 1.7, h: 1.7 },
    { assetId: 'prop.barril', dx: -7.4, dz: 1.6, w: 1.7, h: 1.7 },
    { assetId: 'decoration.banco', dx: 2.8, dz: 1.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.pedra', dx: -6.8, dz: 4.6, w: 1.8, h: 1.6 },
  ],
  alchemist: [
    { assetId: 'decoration.bancada-bar', dx: 0, dz: -4.4, w: 6.4, h: 2.8 },
    { assetId: 'decoration.prateleira', dx: -7.2, dz: -5.2, w: 2.6, h: 2.8 },
    { assetId: 'decoration.prateleira', dx: 7.2, dz: -5.2, w: 2.6, h: 2.8 },
    { assetId: 'decoration.frasco', dx: -3.4, dz: -2.6, w: 1, h: 1.2 },
    { assetId: 'decoration.frasco', dx: 3.4, dz: -2.6, w: 1, h: 1.2 },
    { assetId: 'prop.cristal-rosa', dx: -6.6, dz: 1.8, w: 1.5, h: 1.7 },
    { assetId: 'prop.cristal', dx: 6.6, dz: 1.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.mesa', dx: -4.8, dz: 3.8, w: 2.6, h: 1.9 },
    { assetId: 'decoration.banco', dx: 4.8, dz: 3.8, w: 1.5, h: 1.7 },
    { assetId: 'prop.cogumelo', dx: 0, dz: 4.8, w: 1.3, h: 1.3 },
  ],
  house: [
    { assetId: 'decoration.cama', dx: -5.4, dz: -3.8, w: 3.4, h: 2.4 },
    { assetId: 'decoration.mesa', dx: 4.6, dz: -3.6, w: 2.6, h: 1.9 },
    { assetId: 'decoration.banco', dx: 4.6, dz: -1.4, w: 1.5, h: 1.7 },
    { assetId: 'decoration.prateleira', dx: 0, dz: -5.2, w: 2.6, h: 2.8 },
    { assetId: 'prop.bau', dx: -6.8, dz: 2.4, w: 1.7, h: 1.5 },
    { assetId: 'prop.lanterna', dx: 6.8, dz: 2.2, w: 1.2, h: 1.6 },
    { assetId: 'decoration.caneca', dx: 3.6, dz: -2.6, w: 0.8, h: 0.9 },
  ],
  train_meadow: [
    { assetId: 'decoration.banco', dx: -5.6, dz: -2.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: -3.4, dz: -2.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: 4.6, dz: -2.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.mesa', dx: 0.6, dz: -3.2, w: 2.6, h: 1.9 },
    { assetId: 'prop.caixa', dx: 7.6, dz: 2.4, w: 1.7, h: 1.7 },
    { assetId: 'prop.lanterna', dx: -8, dz: 2.2, w: 1.2, h: 1.6 },
  ],
  train_magma: [
    { assetId: 'decoration.banco', dx: -5.6, dz: -2.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: 4.6, dz: -2.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.mesa', dx: 0.6, dz: -3.2, w: 2.6, h: 1.9 },
    { assetId: 'prop.cristal-roxo', dx: 7.6, dz: 2.2, w: 1.5, h: 1.7 },
    { assetId: 'prop.tocha', dx: -8, dz: 2.2, w: 1.2, h: 1.7 },
    { assetId: 'decoration.bigorna', dx: -7.2, dz: -3.4, w: 2.2, h: 1.9 },
  ],
  zeppelin_mountains: [
    { assetId: 'decoration.mesa', dx: 0.6, dz: -3.4, w: 2.6, h: 1.9 },
    { assetId: 'decoration.banco', dx: -4.8, dz: -2.8, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: 5.4, dz: -2.8, w: 1.5, h: 1.7 },
    { assetId: 'prop.barril', dx: 7.8, dz: 2.4, w: 1.7, h: 1.7 },
    { assetId: 'prop.lanterna', dx: -8, dz: 2.2, w: 1.2, h: 1.6 },
    { assetId: 'decoration.escada', dx: -7.6, dz: -3.6, w: 1.2, h: 2.6 },
  ],
  ship_beach: [
    { assetId: 'decoration.mesa', dx: 0.6, dz: -3.6, w: 2.6, h: 1.9 },
    { assetId: 'decoration.banco', dx: -4.8, dz: -3, w: 1.5, h: 1.7 },
    { assetId: 'decoration.banco', dx: 5.4, dz: -3, w: 1.5, h: 1.7 },
    { assetId: 'prop.barril', dx: -7.8, dz: 2.6, w: 1.7, h: 1.7 },
    { assetId: 'prop.bau-ouro', dx: 7.8, dz: 2.6, w: 1.8, h: 1.6 },
    { assetId: 'prop.lanterna', dx: 0, dz: 3.6, w: 1.2, h: 1.6 },
  ],
};

/** Grupo dono da decoração de interior (taverna/ferraria/...). */
export function decorationGroupForInterior(location: LocationId): GroupId {
  return interiorGroupFor(location);
}
