import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import fallbackConfig from '../../firebase-applet-config.json';
import type { CharacterHeritage, SaveGameData } from './types';

const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || fallbackConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || fallbackConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || fallbackConfig.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || fallbackConfig.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || fallbackConfig.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || fallbackConfig.appId,
};
const firestoreDatabaseId =
  env.VITE_FIREBASE_DATABASE_ID || fallbackConfig.firestoreDatabaseId;

if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.appId) {
  throw new Error('Firebase não configurado. Defina as variáveis VITE_FIREBASE_* no ambiente.');
}

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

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
      providerInfo: auth.currentUser?.providerData.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogleAccount(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    void ensureUserProfile(result.user).catch((error) => console.error('Login concluído; falha ao sincronizar perfil:', error));
    return result.user;
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw error;
  }
}
export async function completeGoogleRedirect(): Promise<void> {
  const result = await getRedirectResult(auth);
  if (result?.user) void ensureUserProfile(result.user).catch((error) => console.error('Login concluído; falha ao sincronizar perfil:', error));
}
export function getGoogleAuthErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    'auth/unauthorized-domain': 'Este domínio ainda não está autorizado no Firebase Authentication.',
    'auth/operation-not-allowed': 'O login Google está desativado no Firebase Console.',
    'auth/popup-blocked': 'O navegador bloqueou a janela Google. Permita pop-ups e tente novamente.',
    'auth/popup-closed-by-user': 'A janela de login foi fechada antes da conclusão.',
    'auth/network-request-failed': 'Falha de rede ao conectar ao Google. Verifique sua conexão.',
    'auth/invalid-api-key': 'A chave pública do Firebase está inválida.',
  };
  return messages[code || ''] || `Não foi possível entrar com Google${code ? ` (${code})` : ''}. Verifique a configuração do Firebase.`;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function clampString(value: string | null | undefined, maxLen: number, fallback: string): string {
  const clean = (value || fallback).trim().slice(0, maxLen);
  return clean || fallback;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampString(user.displayName, 80, 'Guerreiro do Silício');
  const email = clampString(user.email, 120, 'user@siliconage.game');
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
      await setDoc(ref, { displayName, email, updatedAt: serverTimestamp() }, { merge: true });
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
    const inventoryEntries = Object.entries(data.inventory || {}).slice(0, 40);
    const basePayload = {
      ownerId: user.uid,
      slotName: clampString(data.slotName, 64, 'Castelo Carmesim'),
      heritage: data.heritage ? {
        father: { name: clampString(data.heritage.father.name, 24, 'Pai'), ancestry: data.heritage.father.ancestry },
        mother: { name: clampString(data.heritage.mother.name, 24, 'Mãe'), ancestry: data.heritage.mother.ancestry },
        ancestry: data.heritage.ancestry,
        traits: data.heritage.traits.slice(0, 4).map((trait) => clampString(trait, 40, 'Traço')),
        bonuses: {
          vitality: Math.max(-50, Math.min(100, Math.round(data.heritage.bonuses.vitality))),
          attack: Math.max(-20, Math.min(30, Math.round(data.heritage.bonuses.attack))),
          defense: Math.max(-20, Math.min(30, Math.round(data.heritage.bonuses.defense))),
          ether: Math.max(-50, Math.min(100, Math.round(data.heritage.bonuses.ether))),
        },
      } : null,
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
      activeAbilities: (data.activeAbilities || []).slice(0, 4).map((item) => item.slice(0, 64)),
      unlockedAbilities: (data.unlockedAbilities || []).slice(0, 8).map((item) => item.slice(0, 64)),
      inventoryKeys: inventoryEntries.map(([key]) => key.slice(0, 64)),
      inventoryCounts: inventoryEntries.map(([, value]) => Math.max(0, Math.min(999, Math.round(value)))),
      questStage: Math.max(0, Math.min(20, Math.round(data.questStage))),
      secretFound: Boolean(data.secretFound),
      bossDefeated: Boolean(data.bossDefeated),
      dragonUnlocked: Boolean(data.dragonUnlocked),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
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
    const savesQuery = query(
      collection(db, 'users', user.uid, 'saves'),
      where('ownerId', '==', user.uid),
      limit(10),
    );
    const snapshot = await getDocs(savesQuery);
    const saves: SaveGameData[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const inventory: Record<string, number> = {};
      const keys: string[] = Array.isArray(data.inventoryKeys) ? data.inventoryKeys : [];
      const counts: number[] = Array.isArray(data.inventoryCounts) ? data.inventoryCounts : [];
      keys.forEach((key, index) => {
        inventory[key] = typeof counts[index] === 'number' ? counts[index] : 1;
      });
      saves.push({
        slotId: docSnap.id,
        slotName: String(data.slotName || 'Castelo Carmesim'),
        heritage: data.heritage && typeof data.heritage === 'object' ? data.heritage as CharacterHeritage : undefined,
        region: String(data.region || 'Império Carmesim'),
        level: Number(data.level || 1),
        xp: Number(data.xp || 0),
        hp: Number(data.hp || 960),
        maxHp: Number(data.maxHp || 960),
        mp: Number(data.mp || 420),
        maxMp: Number(data.maxMp || 420),
        gold: Number(data.gold || 0),
        playTimeSec: Number(data.playTimeSec || 0),
        posX: Number(data.posX || 0),
        posY: Number(data.posY || 0),
        posZ: Number(data.posZ || 42),
        equippedWeapon: String(data.equippedWeapon || 'crimson_blade'),
        equippedArmor: String(data.equippedArmor || 'obsidian_plate'),
        equippedRelic: String(data.equippedRelic || ''),
        activeAbilities: Array.isArray(data.activeAbilities) ? data.activeAbilities : ['enxame', 'ruptura', 'escudo', 'distorcao'],
        unlockedAbilities: Array.isArray(data.unlockedAbilities) ? data.unlockedAbilities : ['enxame', 'ruptura', 'escudo', 'distorcao', 'sobrecarga', 'reconstrucao'],
        inventory,
        questStage: Number(data.questStage || 0),
        secretFound: Boolean(data.secretFound),
        bossDefeated: Boolean(data.bossDefeated),
        dragonUnlocked: Boolean(data.dragonUnlocked),
        savedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
        source: 'cloud',
      });
    });
    return saves.sort((a, b) => b.savedAt - a.savedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
