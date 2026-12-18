import { getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInAnonymously,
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
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BeaconColorId,
  CharacterSlotData,
  ChibiAnimState,
  HeldItemId,
  LocationId,
  RegionId,
  RemotePlayerPresence,
  WorldActionEvent,
  WorldEventKind,
  WorldGlobalState,
  WorldSlimeSyncState,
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

export async function signInAsGuest(): Promise<User> {
  const cred = await signInAnonymously(auth);
  await ensureUserProfile(cred.user, 'Visitante');
  return cred.user;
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
  await sendEmailVerification(cred.user);
  await ensureUserProfile(cred.user, cleanName);
  return cred.user;
}


export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutAccount(): Promise<void> {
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
  const clampedX = Math.max(-590, Math.min(2590, Number(slot.posX) || 0));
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
 * Publishes live player transform, interior location, animation & exact held item to `world_presence/{uid}`.
 */
let cachedWorldSessionId: string | null = null;
function getWorldSessionId(): string {
  if (cachedWorldSessionId) return cachedWorldSessionId;
  // Keep this identifier in memory only: duplicated browser tabs can clone
  // sessionStorage, but each running tab must own a different presence identity.
  cachedWorldSessionId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return cachedWorldSessionId;
}

/** A presence document unchanged for this long (on the local clock) is treated as offline. */
const PRESENCE_STALE_MS = 20_000;
/** Records older than this on first sight belong to clients that vanished long ago. */
const PRESENCE_ABANDONED_MS = 180_000;

type WorldPresenceContext = {
  uid: string;
  firestore: ReturnType<typeof getFirestore>;
  isSessionIdentity: boolean;
};

let worldPresenceContextPromise: Promise<WorldPresenceContext> | null = null;
let modernPresenceMode = false;
let legacyPresenceMode = false;

async function getWorldPresenceContext(): Promise<WorldPresenceContext> {
  if (worldPresenceContextPromise) return worldPresenceContextPromise;

  worldPresenceContextPromise = (async () => {
    const sessionId = getWorldSessionId();
    const appName = `silicon-age-presence-${sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 90)}`;
    const presenceApp =
      getApps().find((candidate) => candidate.name === appName) ||
      initializeApp(firebaseConfig, appName);

    try {
      // Separate anonymous auth gives every tab/device a distinct avatar while
      // keeping the user's Google account and character saves untouched.
      const presenceAuth = getAuth(presenceApp);
      const presenceUser = presenceAuth.currentUser || (await signInAnonymously(presenceAuth)).user;
      return {
        uid: presenceUser.uid,
        firestore: getFirestore(presenceApp, firebaseConfig.firestoreDatabaseId),
        isSessionIdentity: true,
      };
    } catch (error) {
      // If Anonymous Authentication is disabled in Firebase, preserve online
      // play for regular signed-in accounts as a compatibility fallback.
      const signedInUser = auth.currentUser;
      if (!signedInUser) throw error;
      console.warn('Anonymous presence auth unavailable; falling back to the signed-in account UID.');
      return { uid: signedInUser.uid, firestore: db, isSessionIdentity: false };
    }
  })().catch((error) => {
    worldPresenceContextPromise = null;
    throw error;
  });

  return worldPresenceContextPromise;
}

export async function publishWorldPresence(
  uid: string,
  slotIndex: number,
  data: {
    characterName: string;
    region: RegionId;
    location: LocationId;
    x: number;
    y: number;
    z: number;
    facingAngle: number;
    animState: ChibiAnimState;
    armorId: CharacterSlotData['armorId'];
    weaponId: HeldItemId;
    hairTone: CharacterSlotData['hairTone'];
    eyeTone: CharacterSlotData['eyeTone'];
  },
): Promise<void> {
  const presence = await getWorldPresenceContext();
  const presenceUid = presence.uid;
  const playerId = `${uid}_slot_${slotIndex}`;
  const path = `world_presence/${playerId}`;
  const values = {
    characterName: data.characterName.trim().slice(0, 24) || 'Viajante',
    region: data.region,
    location: data.location,
    x: Math.max(-590, Math.min(2590, Number(data.x.toFixed(2)))),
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
  };

  const writeLegacyPresence = async () => {
    // Old deployed rules authorize only world_presence/{request.auth.uid}
    // and accept only this legacy field set.
    await setDoc(doc(presence.firestore, 'world_presence', presenceUid), {
      uid: presenceUid,
      ...values,
    });
    modernPresenceMode = false;
    legacyPresenceMode = true;
  };

  const writeModernPresence = async () => {
    const ref = doc(presence.firestore, 'world_presence', playerId);
    const sessionId = getWorldSessionId();
    await runTransaction(presence.firestore, async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists()) {
        const current = existing.data();
        const lastSeen = (current.updatedAt as Timestamp | undefined)?.toMillis?.() || 0;
        if (
          current.sessionId &&
          current.sessionId !== sessionId &&
          Date.now() - lastSeen < 15_000
        ) {
          throw new Error('Este personagem já está conectado em outra aba ou dispositivo.');
        }
      }
      transaction.set(ref, {
        uid: presenceUid,
        playerId,
        sessionId,
        ...values,
      });
    });
    modernPresenceMode = true;
    legacyPresenceMode = false;
  };

  if (legacyPresenceMode) {
    try {
      await writeLegacyPresence();
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `world_presence/${presenceUid}`);
    }
  }

  try {
    // Prefer the per-character document when the new rules are deployed.
    await writeModernPresence();
    return;
  } catch (modernError) {
    if (modernError instanceof Error && modernError.message.includes('já está conectado')) {
      throw modernError;
    }
    const message = modernError instanceof Error ? modernError.message : String(modernError);
    if (!message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(modernError, OperationType.WRITE, path);
    }

    // Older deployed rules only authorize world_presence/{auth.uid}.
    try {
      await writeLegacyPresence();
      legacyPresenceMode = true;
      return;
    } catch (legacyError) {
      handleFirestoreError(legacyError, OperationType.WRITE, `world_presence/${presenceUid}`);
    }
  }
}

export async function clearWorldPresence(uid: string, slotIndex: number): Promise<void> {
  try {
    const presence = await getWorldPresenceContext();
    // The session-specific legacy document is always owned by this session.
    await deleteDoc(doc(presence.firestore, 'world_presence', presence.uid)).catch(() => {});
    // Under the new rules, remove only the modern lease owned by this session.
    if (modernPresenceMode) {
      const modernRef = doc(presence.firestore, 'world_presence', `${uid}_slot_${slotIndex}`);
      await runTransaction(presence.firestore, async (transaction) => {
        const current = await transaction.get(modernRef);
        if (current.exists() && current.data().sessionId === getWorldSessionId()) {
          transaction.delete(modernRef);
        }
      }).catch(() => {});
      modernPresenceMode = false;
    }
  } catch (error) {
    console.warn('Could not clear this session world presence:', error);
  }
}

/**
 * Subscribes in real time (`onSnapshot`) to ALL active online players in the shared world & interiors!
 */
export function subscribeWorldPresence(
  myUid: string,
  onPlayers: (players: RemotePlayerPresence[]) => void,
): Unsubscribe {
  let unsubscribe: Unsubscribe | null = null;
  let cancelled = false;

  void getWorldPresenceContext()
    .then((presence) => {
      if (cancelled) return;

      const liveQuery = query(
        collection(presence.firestore, 'world_presence'),
        where('active', '==', true),
        limit(100),
      );

      // Freshness is judged by "did this document change recently on MY clock", not by
      // comparing the server timestamp with the local clock: any clock skew above the
      // stale window used to hide every other player.
      const lastChange = new Map<string, { stamp: number; seenAt: number }>();

      unsubscribe = onSnapshot(
        liveQuery,
        (snapshot) => {
          const now = Date.now();
          const remotes: RemotePlayerPresence[] = [];
          const liveIds = new Set<string>();
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            // Ignore only this browser session and old records from this account.
            if (d.uid === presence.uid) return;
            if (!d.playerId && d.uid === myUid) return;

            const ts = d.updatedAt as Timestamp | null;
            const stamp = ts?.toMillis ? ts.toMillis() : 0;
            const known = lastChange.get(docSnap.id);
            if (!known) {
              // First sight: discard only clearly abandoned records (tolerates large skew).
              if (stamp && now - stamp > PRESENCE_ABANDONED_MS) return;
              lastChange.set(docSnap.id, { stamp, seenAt: now });
            } else if (known.stamp !== stamp) {
              known.stamp = stamp;
              known.seenAt = now;
            } else if (now - known.seenAt > PRESENCE_STALE_MS) {
              return;
            }
            liveIds.add(docSnap.id);
            const updatedMs = now;

            remotes.push({
              uid: String(d.accountUid || d.uid),
              playerId: String(d.playerId || docSnap.id),
              characterName: String(d.characterName || 'Viajante'),
              region: (d.region as RegionId) || 'meadow',
              location: (d.location as LocationId) || 'overworld',
              x: Number(d.x) || 0,
              y: Number(d.y) || 0,
              z: Number(d.z) || 0,
              facingAngle: Number(d.facingAngle) || 0,
              animState: (d.animState as ChibiAnimState) || 'idle',
              armorId: d.armorId || 'none',
              weaponId: (d.weaponId as HeldItemId) || 'none',
              hairTone: d.hairTone || 'obsidian',
              eyeTone: d.eyeTone || 'crimson',
              active: true,
              updatedAtMs: updatedMs,
            });
          });
          for (const id of lastChange.keys()) {
            if (!liveIds.has(id)) lastChange.delete(id);
          }
          onPlayers(remotes);
        },
        (error) => {
          console.error('World presence subscription failed:', error);
          handleFirestoreError(error, OperationType.LIST, 'world_presence');
        },
      );
    })
    .catch((error) => {
      console.error('Could not initialize multiplayer presence:', error);
      onPlayers([]);
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

/**
 * Publishes shared slime HP / defeat / respawn so ANY player's attacks immediately impact the shared world!
 */
export async function publishWorldSlimeState(
  uid: string,
  characterName: string,
  slime: WorldSlimeSyncState,
): Promise<void> {
  const path = `world_slimes/${slime.slimeId}`;
  const ref = doc(db, 'world_slimes', slime.slimeId);
  try {
    await setDoc(ref, {
      slimeId: slime.slimeId,
      region: slime.region,
      hp: Math.max(0, Math.min(20, Number(slime.hp.toFixed(2)))),
      maxHp: Math.max(1, Math.min(20, Math.round(slime.maxHp))),
      respawnAtMs: Math.max(0, Math.round(slime.respawnAtMs)),
      lastHitByUid: uid,
      lastHitByName: characterName.trim().slice(0, 24) || 'Viajante',
      hitSeq: Math.max(0, Math.round(slime.hitSeq)),
      x: Math.max(-590, Math.min(590, Number(slime.x.toFixed(2)))),
      z: Math.max(-590, Math.min(590, Number(slime.z.toFixed(2)))),
      active: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeWorldSlimes(
  onSlimes: (slimes: WorldSlimeSyncState[]) => void,
): Unsubscribe {
  const path = 'world_slimes';
  const liveQuery = query(
    collection(db, path),
    where('active', '==', true),
    limit(40),
  );
  return onSnapshot(
    liveQuery,
    (snapshot) => {
      const items: WorldSlimeSyncState[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          slimeId: String(d.slimeId),
          region: (d.region as RegionId) || 'meadow',
          hp: Number(d.hp) || 0,
          maxHp: Number(d.maxHp) || 3,
          respawnAtMs: Number(d.respawnAtMs) || 0,
          lastHitByUid: String(d.lastHitByUid || ''),
          lastHitByName: String(d.lastHitByName || 'Viajante'),
          hitSeq: Number(d.hitSeq) || 0,
          x: Number(d.x) || 0,
          z: Number(d.z) || 0,
        });
      });
      onSlimes(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

/**
 * Subscribes to the shared persistent Global World State (Silicon Beacon, Tavern Cheers, Total Slimes Slain).
 */
export function subscribeWorldGlobalState(
  onState: (state: WorldGlobalState) => void,
): Unsubscribe {
  const path = 'world_state/global';
  const ref = doc(db, 'world_state', 'global');
  return onSnapshot(
    ref,
    (docSnap) => {
      if (!docSnap.exists()) return;
      const d = docSnap.data();
      const ts = d.updatedAt as Timestamp | null;
      onState({
        beaconColor: (d.beaconColor as BeaconColorId) || 'cyan',
        totalSlimesSlain: Number(d.totalSlimesSlain) || 0,
        tavernCheersCount: Number(d.tavernCheersCount) || 0,
        lastHeroUid: String(d.lastHeroUid || ''),
        lastHeroName: String(d.lastHeroName || 'Mundo'),
        lastActionText: String(d.lastActionText || 'O mundo pulsa em silício.'),
        updatedAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function publishWorldGlobalState(
  uid: string,
  characterName: string,
  next: {
    beaconColor: BeaconColorId;
    totalSlimesSlain: number;
    tavernCheersCount: number;
    lastActionText: string;
  },
): Promise<void> {
  const path = 'world_state/global';
  const ref = doc(db, 'world_state', 'global');
  try {
    await setDoc(ref, {
      beaconColor: next.beaconColor,
      totalSlimesSlain: Math.max(0, Math.min(99999999, Math.round(next.totalSlimesSlain))),
      tavernCheersCount: Math.max(0, Math.min(99999999, Math.round(next.tavernCheersCount))),
      lastHeroUid: uid,
      lastHeroName: characterName.trim().slice(0, 24) || 'Viajante',
      lastActionText: next.lastActionText.trim().slice(0, 96) || 'Ação no mundo',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Broadcasts a live world action event (Slime Kill, Tavern Round, Beacon Pulse, Arrival)
 * so EVERY online player sees the world react in real time!
 */
export async function publishWorldActionEvent(
  uid: string,
  event: {
    actorName: string;
    kind: WorldEventKind;
    region: RegionId;
    location: LocationId;
    x: number;
    z: number;
    message: string;
    accentHex: string;
  },
): Promise<void> {
  const eventId = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `world_events/${eventId}`;
  const ref = doc(db, 'world_events', eventId);
  try {
    await setDoc(ref, {
      actorUid: uid,
      actorName: event.actorName.trim().slice(0, 24) || 'Viajante',
      kind: event.kind,
      region: event.region,
      location: event.location,
      x: Math.max(-590, Math.min(2590, Number(event.x.toFixed(1)))),
      z: Math.max(-590, Math.min(590, Number(event.z.toFixed(1)))),
      message: event.message.trim().slice(0, 100),
      accentHex: event.accentHex.slice(0, 12),
      active: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeWorldActionEvents(
  onEvents: (events: WorldActionEvent[]) => void,
): Unsubscribe {
  const path = 'world_events';
  const liveQuery = query(
    collection(db, path),
    where('active', '==', true),
    limit(25),
  );
  return onSnapshot(
    liveQuery,
    (snapshot) => {
      const items: WorldActionEvent[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt as Timestamp | null;
        items.push({
          id: docSnap.id,
          actorUid: String(d.actorUid || ''),
          actorName: String(d.actorName || 'Viajante'),
          kind: (d.kind as WorldEventKind) || 'beacon_pulse',
          region: (d.region as RegionId) || 'meadow',
          location: (d.location as LocationId) || 'overworld',
          x: Number(d.x) || 0,
          z: Number(d.z) || 0,
          message: String(d.message || ''),
          accentHex: String(d.accentHex || '#22d3ee'),
          createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
        });
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onEvents(items.slice(0, 8));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}
