import { isValidCharacterId, resolveCharacterId } from './MultiplayerLease';
import type {
  ArmorId,
  CharacterSlotData,
  EyeTone,
  HairTone,
  HeldItemId,
  RegionId,
} from './types';

/**
 * Pure character-slot assembly, shared by the Firebase layer and tests.
 *
 * Regression (2026-12-18): in a fresh browser profile, an account with
 * characters showed all four slots blank with no error. The load used a
 * cache-first query (`where ownerId == uid`) and the UI swallowed any
 * failure into empty slots, so an empty local cache / denied list looked
 * exactly like "this account has no characters". Slots are therefore
 * assembled from whatever documents the server returns — including legacy
 * documents missing `ownerId`/`slotIndex`, whose index comes from the
 * deterministic document id (`slot_0`..`slot_3`) — and load failures are
 * surfaced to the player instead of rendering blank slots.
 */

export interface CharacterSlotDocLike {
  id: string;
  data: Record<string, unknown>;
}

const REGIONS: RegionId[] = ['meadow', 'magma', 'mountains', 'beach'];
const HAIR_TONES: HairTone[] = ['obsidian', 'ash', 'crimson', 'ivory'];
const EYE_TONES: EyeTone[] = ['crimson', 'cyan', 'amber', 'emerald'];
const ARMOR_IDS: ArmorId[] = ['none', 'gothic_plate'];
const WEAPON_IDS: HeldItemId[] = [
  'none', 'gothic_sword', 'silicon_blade', 'forge_hammer',
  'silicon_staff', 'mead_mug', 'health_potion',
];

function pick<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return typeof value === 'string' && (allowed as string[]).includes(value)
    ? (value as T)
    : fallback;
}

function num(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Slot index from the document data, falling back to the `slot_N` doc id. */
export function characterSlotIndex(doc: CharacterSlotDocLike): number | null {
  const fromData = Number(doc.data.slotIndex);
  if (Number.isInteger(fromData) && fromData >= 0 && fromData < 4) return fromData;
  const match = /^slot_([0-3])$/.exec(doc.id);
  return match ? Number(match[1]) : null;
}

export function parseCharacterSlotDoc(
  uid: string,
  doc: CharacterSlotDocLike,
): CharacterSlotData | null {
  const idx = characterSlotIndex(doc);
  if (idx === null) return null;
  const d = doc.data;
  const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 24) : 'Viajante';
  return {
    slotIndex: idx,
    // Legacy documents may lack ownerId; the path users/{uid}/characters
    // already proves ownership, so never drop the character over it.
    ownerId: typeof d.ownerId === 'string' && d.ownerId ? d.ownerId : uid,
    characterId: resolveCharacterId(d.characterId),
    name,
    hairTone: pick(d.hairTone, HAIR_TONES, 'obsidian'),
    eyeTone: pick(d.eyeTone, EYE_TONES, 'crimson'),
    region: pick(d.region, REGIONS, 'meadow'),
    armorId: pick(d.armorId, ARMOR_IDS, 'none'),
    weaponId: pick(d.weaponId, WEAPON_IDS, 'gothic_sword'),
    level: Math.max(1, Math.min(99, Math.round(num(d.level, 1)))),
    xp: Math.max(0, num(d.xp, 0)),
    slimesDefeated: Math.max(0, num(d.slimesDefeated, 0)),
    posX: num(d.posX, 0),
    posY: num(d.posY, 0),
    posZ: num(d.posZ, 0),
  };
}

/** Assembles the four slots; documents that cannot be placed are skipped. */
export function assembleCharacterSlots(
  uid: string,
  docs: CharacterSlotDocLike[],
): Array<CharacterSlotData | null> {
  const slots: Array<CharacterSlotData | null> = [null, null, null, null];
  for (const doc of docs) {
    const slot = parseCharacterSlotDoc(uid, doc);
    if (slot && !slots[slot.slotIndex]) slots[slot.slotIndex] = slot;
  }
  return slots;
}

export function countCharacterSlots(slots: Array<CharacterSlotData | null>): number {
  return slots.filter(Boolean).length;
}

/** True when a stored document still needs its permanent characterId backfilled. */
export function needsCharacterIdBackfill(doc: CharacterSlotDocLike): boolean {
  return !isValidCharacterId(doc.data.characterId);
}

/**
 * Player-visible message for a failed character load. A failed load must
 * never look like an account with no characters.
 */
export function characterSlotsLoadErrorMessage(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  const message = error instanceof Error ? error.message : String(error);
  if (
    code === 'permission-denied'
    || code === 'firestore/permission-denied'
    || message.includes('Missing or insufficient permissions')
    || message.includes('PERMISSION_DENIED')
  ) {
    return 'Não foi possível carregar os personagens da sua conta: o banco da Vercel recusou a leitura. Seus personagens não foram apagados — toque em Tentar novamente.';
  }
  return 'Não foi possível carregar os personagens da sua conta. Verifique sua conexão e toque em Tentar novamente — seus personagens não foram apagados.';
}
