import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  CharacterSlotData,
  ChibiAnimState,
  RemotePlayerPresence,
} from './types';

// Initialize Firebase SDK with explicit named Firestore Database ID!
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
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

// Startup connectivity test (catches offline / database-ID configuration issues early)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuthChanges(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim().slice(0, 40) || email.split('@')[0] || 'Viajante';
  await updateProfile(cred.user, { displayName: cleanName });
  // Best-effort email verification dispatch
  sendEmailVerification(cred.user).catch(() => {});
  await ensureUserProfile(cred.user, cleanName);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (uid) {
    await clearWorldPresence(uid).catch(() => {});
  }
  await signOut(auth);
}

/**
 * Ensures the parent `/users/{uid}` profile document exists (required by Master Gate rules).
 */
export async function ensureUserProfile(user: User, overrideName?: string): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (overrideName || user.displayName || user.email?.split('@')[0] || 'Viajante').slice(0, 80);
  const email = (user.email || `${user.uid}@player.local`).slice(0, 120);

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
      await updateDoc(ref, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Loads all 4 character slots for an account (empty slots return `null`).
 */
export async function loadCharacterSlots(uid: string): Promise<Array<CharacterSlotData | null>> {
  const slots: Array<CharacterSlotData | null> = [null, null, null, null];
  const path = `users/${uid}/characters`;
  try {
    const q = query(
      collection(db, 'users', uid, 'characters'),
      where('ownerId', '==', uid),
      limit(4),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const idx = Number(d.slotIndex);
      if (idx >= 0 && idx < 4) {
        slots[idx] = {
          slotIndex: idx,
          ownerId: String(d.ownerId),
          name: String(d.name),
          hairTone: d.hairTone,
          eyeTone: d.eyeTone,
          region: d.region,
          armorId: d.armorId,
          weaponId: d.weaponId,
          level: Number(d.level) || 1,
          xp: Number(d.xp) || 0,
          slimesDefeated: Number(d.slimesDefeated) || 0,
          posX: Number(d.posX) || 0,
          posY: Number(d.posY) || 0,
          posZ: Number(d.posZ) || 0,
        };
      }
    });
    return slots;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Creates or updates a character slot under `/users/{uid}/characters/slot_{idx}`.
 */
export async function saveCharacterSlot(
  uid: string,
  slot: CharacterSlotData,
  isNew: boolean,
): Promise<void> {
  const slotId = `slot_${slot.slotIndex}`;
  const path = `users/${uid}/characters/${slotId}`;
  const ref = doc(db, 'users', uid, 'characters', slotId);

  const clampedName = slot.name.trim().slice(0, 24) || 'Viajante';
  const clampedX = Math.max(-590, Math.min(590, Number(slot.posX) || 0));
  const clampedY = Math.max(-90, Math.min(290, Number(slot.posY) || 0));
  const clampedZ = Math.max(-590, Math.min(590, Number(slot.posZ) || 0));

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        slotIndex: slot.slotIndex,
        name: clampedName,
        hairTone: slot.hairTone,
        eyeTone: slot.eyeTone,
        region: slot.region,
        armorId: slot.armorId,
        weaponId: slot.weaponId,
        level: Math.max(1, Math.min(99, Math.round(slot.level))),
        xp: Math.max(0, Math.min(9999999, Math.round(slot.xp))),
        slimesDefeated: Math.max(0, Math.min(999999, Math.round(slot.slimesDefeated))),
        posX: clampedX,
        posY: clampedY,
        posZ: clampedZ,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clampedName,
        hairTone: slot.hairTone,
        eyeTone: slot.eyeTone,
        region: slot.region,
        armorId: slot.armorId,
        weaponId: slot.weaponId,
        level: Math.max(1, Math.min(99, Math.round(slot.level))),
        xp: Math.max(0, Math.min(9999999, Math.round(slot.xp))),
        slimesDefeated: Math.max(0, Math.min(999999, Math.round(slot.slimesDefeated))),
        posX: clampedX,
        posY: clampedY,
        posZ: clampedZ,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCharacterSlot(uid: string, slotIndex: number): Promise<void> {
  const slotId = `slot_${slotIndex}`;
  const path = `users/${uid}/characters/${slotId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'characters', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Publishes live player transform, animation & equipment to the shared online world (`world_presence/{uid}`).
 */
export async function publishWorldPresence(
  uid: string,
  data: {
    characterName: string;
    region: CharacterSlotData['region'];
    x: number;
    y: number;
    z: number;
    facingAngle: number;
    animState: ChibiAnimState;
    armorId: CharacterSlotData['armorId'];
    weaponId: CharacterSlotData['weaponId'];
    hairTone: CharacterSlotData['hairTone'];
    eyeTone: CharacterSlotData['eyeTone'];
  },
): Promise<void> {
  const path = `world_presence/${uid}`;
  const ref = doc(db, 'world_presence', uid);
  try {
    await setDoc(ref, {
      uid,
      characterName: data.characterName.trim().slice(0, 24) || 'Viajante',
      region: data.region,
      x: Math.max(-590, Math.min(590, Number(data.x.toFixed(2)))),
      y: Math.max(-90, Math.min(290, Number(data.y.toFixed(2)))),
      z: Math.max(-590, Math.min(590, Number(data.z.toFixed(2)))),
      facingAngle: Math.max(-9.9, Math.min(9.9, Number(data.facingAngle.toFixed(3)))),
      animState: data.animState,
      armorId: data.armorId,
      weaponId: data.weaponId,
      hairTone: data.hairTone,
      eyeTone: data.eyeTone,
      active: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearWorldPresence(uid: string): Promise<void> {
  const path = `world_presence/${uid}`;
  try {
    await deleteDoc(doc(db, 'world_presence', uid));
  } catch (error) {
    // Best-effort cleanup on disconnect
    console.warn('Could not clear world presence:', path, error);
  }
}

/**
 * Subscribes in real time (`onSnapshot`) to ALL active online players in the shared world!
 */
export function subscribeWorldPresence(
  myUid: string,
  onPlayers: (players: RemotePlayerPresence[]) => void,
): Unsubscribe {
  const path = 'world_presence';
  const liveQuery = query(
    collection(db, path),
    where('active', '==', true),
    limit(30),
  );

  return onSnapshot(
    liveQuery,
    (snapshot) => {
      const now = Date.now();
      const remotes: RemotePlayerPresence[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.uid === myUid) return;
        const ts = d.updatedAt as Timestamp | null;
        const updatedMs = ts?.toMillis ? ts.toMillis() : now;
        // Filter out disconnected stale records older than 2 minutes
        if (now - updatedMs > 120_000) return;

        remotes.push({
          uid: String(d.uid),
          characterName: String(d.characterName || 'Viajante'),
          region: d.region || 'meadow',
          x: Number(d.x) || 0,
          y: Number(d.y) || 0,
          z: Number(d.z) || 0,
          facingAngle: Number(d.facingAngle) || 0,
          animState: d.animState || 'idle',
          armorId: d.armorId || 'none',
          weaponId: d.weaponId || 'none',
          hairTone: d.hairTone || 'obsidian',
          eyeTone: d.eyeTone || 'crimson',
          active: true,
          updatedAtMs: updatedMs,
        });
      });
      onPlayers(remotes);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}
