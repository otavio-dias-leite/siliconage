import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { SaveGameData } from './types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogleAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  if (result.user) {
    await ensureUserProfile(result.user);
  }
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function clampString(val: string, maxLen: number, fallback: string): string {
  const clean = (val || fallback).trim().slice(0, maxLen);
  return clean.length > 0 ? clean : fallback;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampString(user.displayName || 'Guerreiro do Silício', 80, 'Guerreiro');
  const email = clampString(user.email || 'user@siliconage.game', 120, 'user@siliconage.game');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          displayName,
          email,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveToCloud(slotId: string, data: SaveGameData): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeSlotId = slotId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'slot_1';
  const path = `users/${user.uid}/saves/${safeSlotId}`;
  try {
    await ensureUserProfile(user);
    const ref = doc(db, 'users', user.uid, 'saves', safeSlotId);
    const existing = await getDoc(ref);

    const invEntries = Object.entries(data.inventory).slice(0, 40);
    const inventoryKeys = invEntries.map(([k]) => k.slice(0, 64));
    const inventoryCounts = invEntries.map(([, v]) => Math.max(0, Math.min(999, Math.round(v))));

    const basePayload = {
      ownerId: user.uid,
      slotName: clampString(data.slotName, 64, 'Castelo Carmesim'),
      region: clampString(data.region, 64, 'Império Carmesim'),
      level: Math.max(1, Math.min(99, Math.round(data.level))),
      xp: Math.max(0, Math.min(9999999, Math.round(data.xp))),
      hp: Math.max(0, Math.min(99999, Math.round(data.hp))),
      maxHp: Math.max(1, Math.min(99999, Math.round(data.maxHp))),
      mp: Math.max(0, Math.min(99999, Math.round(data.mp))),
      maxMp: Math.max(1, Math.min(99999, Math.round(data.maxMp))),
      gold: Math.max(0, Math.min(9999999, Math.round(data.gold))),
      playTimeSec: Math.max(0, Math.min(99999999, Math.round(data.playTimeSec))),
      posX: Math.max(-1000, Math.min(1000, Number(data.posX.toFixed(2)))),
      posY: Math.max(-200, Math.min(500, Number(data.posY.toFixed(2)))),
      posZ: Math.max(-1000, Math.min(1000, Number(data.posZ.toFixed(2)))),
      equippedWeapon: clampString(data.equippedWeapon, 64, 'crimson_blade'),
      equippedArmor: clampString(data.equippedArmor, 64, 'obsidian_plate'),
      equippedRelic: (data.equippedRelic || '').slice(0, 64),
      activeAbilities: data.activeAbilities.slice(0, 4).map((a) => a.slice(0, 64)),
      unlockedAbilities: data.unlockedAbilities.slice(0, 8).map((a) => a.slice(0, 64)),
      inventoryKeys,
      inventoryCounts,
      questStage: Math.max(0, Math.min(20, Math.round(data.questStage))),
      secretFound: Boolean(data.secretFound),
      bossDefeated: Boolean(data.bossDefeated),
      dragonUnlocked: Boolean(data.dragonUnlocked),
      updatedAt: serverTimestamp(),
    };

    if (!existing.exists()) {
      await setDoc(ref, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, basePayload, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudSaves(): Promise<SaveGameData[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = `users/${user.uid}/saves`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'saves'),
      where('ownerId', '==', user.uid),
      limit(10),
    );
    const snap = await getDocs(q);
    const saves: SaveGameData[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const inv: Record<string, number> = {};
      const keys: string[] = Array.isArray(d.inventoryKeys) ? d.inventoryKeys : [];
      const counts: number[] = Array.isArray(d.inventoryCounts) ? d.inventoryCounts : [];
      keys.forEach((k, i) => {
        inv[k] = typeof counts[i] === 'number' ? counts[i] : 1;
      });
      saves.push({
        slotId: docSnap.id,
        slotName: String(d.slotName || 'Castelo Carmesim'),
        region: String(d.region || 'Império Carmesim'),
        level: Number(d.level || 1),
        xp: Number(d.xp || 0),
        hp: Number(d.hp || 960),
        maxHp: Number(d.maxHp || 960),
        mp: Number(d.mp || 420),
        maxMp: Number(d.maxMp || 420),
        gold: Number(d.gold || 0),
        playTimeSec: Number(d.playTimeSec || 0),
        posX: Number(d.posX || 0),
        posY: Number(d.posY || 0),
        posZ: Number(d.posZ || 42),
        equippedWeapon: String(d.equippedWeapon || 'crimson_blade'),
        equippedArmor: String(d.equippedArmor || 'obsidian_plate'),
        equippedRelic: String(d.equippedRelic || ''),
        activeAbilities: Array.isArray(d.activeAbilities) ? d.activeAbilities : ['enxame', 'ruptura', 'escudo', 'distorcao'],
        unlockedAbilities: Array.isArray(d.unlockedAbilities) ? d.unlockedAbilities : ['enxame', 'ruptura', 'escudo', 'distorcao', 'sobrecarga', 'reconstrucao'],
        inventory: inv,
        questStage: Number(d.questStage || 0),
        secretFound: Boolean(d.secretFound),
        bossDefeated: Boolean(d.bossDefeated),
        dragonUnlocked: Boolean(d.dragonUnlocked),
        savedAt: d.updatedAt?.toMillis ? d.updatedAt.toMillis() : Date.now(),
        source: 'cloud',
      });
    });
    return saves.sort((a, b) => b.savedAt - a.savedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
