import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { db } from './FirebaseMultiplayer';
import type { ArmorId, EyeTone, HairTone, HeldItemId } from './types';

export interface FirebasePersonaPreset {
  id: string;
  name: string;
  description: string;
  hairTone: HairTone;
  eyeTone: EyeTone;
  armorId: ArmorId;
  weaponId: HeldItemId;
}

const hairValues: HairTone[] = ['obsidian', 'ash', 'crimson', 'ivory'];
const eyeValues: EyeTone[] = ['crimson', 'cyan', 'amber', 'emerald'];
const armorValues: ArmorId[] = ['none', 'gothic_plate'];
const itemValues: HeldItemId[] = ['none', 'gothic_sword', 'silicon_blade', 'forge_hammer', 'silicon_staff', 'mead_mug', 'health_potion'];

function pickString(source: Record<string, unknown>, keys: string[], fallback: string): string {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return fallback;
}

function enumValue<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return typeof value === 'string' && allowed.includes(value as T) ? value as T : fallback;
}

function normalizePersona(id: string, raw: Record<string, unknown>): FirebasePersonaPreset {
  const appearance = raw.appearance && typeof raw.appearance === 'object'
    ? raw.appearance as Record<string, unknown>
    : {};
  const visual = raw.visual && typeof raw.visual === 'object'
    ? raw.visual as Record<string, unknown>
    : {};
  const data = { ...raw, ...visual, ...appearance };
  return {
    id,
    name: pickString(data, ['name', 'nome', 'displayName', 'characterName', 'personagem'], 'Personagem'),
    description: pickString(data, ['description', 'descricao', 'lore', 'classe', 'race', 'raca'], 'Modelo de personagem do Firebase'),
    hairTone: enumValue(data.hairTone ?? data.hair ?? data.cabelo, hairValues, 'obsidian'),
    eyeTone: enumValue(data.eyeTone ?? data.eyes ?? data.olhos, eyeValues, 'crimson'),
    armorId: enumValue(data.armorId ?? data.armor ?? data.armadura, armorValues, 'none'),
    weaponId: enumValue(data.weaponId ?? data.weapon ?? data.arma, itemValues, 'gothic_sword'),
  };
}

/** Live catalog of persona templates stored in the existing Firestore "personas" collection. */
export function subscribeFirebasePersonas(
  onPersonas: (personas: FirebasePersonaPreset[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, 'personas'),
    (snapshot) => onPersonas(snapshot.docs.map((item) => normalizePersona(item.id, item.data()))),
    (error) => {
      console.error('Não foi possível carregar personas do Firebase:', error);
      onError?.(error);
    },
  );
}
