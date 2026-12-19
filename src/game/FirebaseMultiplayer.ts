import { initializeApp } from 'firebase/app';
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
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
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
import {
  canDeletePresenceLease,
  claimPresenceLease,
  isDisplayablePresence,
  isPermissionDeniedError,
  isPresenceHeldByOtherSession,
  isValidCharacterId,
  resolveCharacterId,
  shouldApplySave,
} from './MultiplayerLease';
import {
  assembleCharacterSlots,
  characterSlotIndex,
  countCharacterSlots,
  needsCharacterIdBackfill,
  type CharacterSlotDocLike,
} from './CharacterSlots';
import {
  CHAT_HISTORY_LIMIT,
  CHAT_MAX_NAME_LENGTH,
  validateChatMessage,
  type WorldChatMessage,
  type WorldChatScope,
} from './WorldChat';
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
 *
 * Always reads from the SERVER, never the local cache: in a fresh browser
 * profile a cache-first query resolved with four blank slots and no error,
 * hiding the account's real characters. If the list query returns nothing
 * (legacy documents without `ownerId` are invisible to it) or is denied,
 * the deterministic documents `slot_0`..`slot_3` are read directly.
 * Failures throw so the UI can show a visible, retryable error instead of
 * silently rendering an account with no characters.
 */
export async function loadCharacterSlots(uid: string): Promise<Array<CharacterSlotData | null>> {
  const path = `users/${uid}/characters`;
  const docs: CharacterSlotDocLike[] = [];
  let listError: unknown = null;
  try {
    const q = query(
      collection(db, 'users', uid, 'characters'),
      where('ownerId', '==', uid),
      limit(4),
    );
    const snap = await getDocsFromServer(q);
    snap.forEach((docSnap) => {
      docs.push({ id: docSnap.id, data: docSnap.data() as Record<string, unknown> });
    });
  } catch (error) {
    listError = error;
  }

  if (countCharacterSlots(assembleCharacterSlots(uid, docs)) === 0) {
    // Direct reads by deterministic id: covers legacy documents the
    // ownerId query cannot see, and a denied/failed list query.
    const direct = await Promise.allSettled(
      [0, 1, 2, 3].map(async (idx) => {
        const snap = await getDocFromServer(doc(db, 'users', uid, 'characters', `slot_${idx}`));
        return snap.exists()
          ? { id: snap.id, data: snap.data() as Record<string, unknown> }
          : null;
      }),
    );
    const directDocs = direct
      .filter((r): r is PromiseFulfilledResult<CharacterSlotDocLike | null> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((d): d is CharacterSlotDocLike => d !== null);
    if (directDocs.length > 0) {
      docs.length = 0;
      docs.push(...directDocs);
    } else if (listError) {
      // Neither path could read the account: surface the failure instead
      // of pretending the account has no characters.
      handleFirestoreError(listError, OperationType.LIST, path);
    } else {
      const firstFailure = direct.find((r) => r.status === 'rejected');
      if (firstFailure && direct.every((r) => r.status === 'rejected')) {
        handleFirestoreError(
          (firstFailure as PromiseRejectedResult).reason,
          OperationType.LIST,
          path,
        );
      }
    }
  }

  const slots = assembleCharacterSlots(uid, docs);
  for (const docLike of docs) {
    const slot = slots[characterSlotIndex(docLike) ?? -1];
    if (slot && needsCharacterIdBackfill(docLike)) {
      // Legacy save: persist the minted permanent id so the character's
      // multiplayer lease identity is stable across sessions/devices.
      void updateDoc(doc(db, 'users', uid, 'characters', docLike.id), {
        characterId: slot.characterId,
        updatedAt: serverTimestamp(),
      }).catch((error) => console.warn('Could not backfill characterId:', error));
    }
  }
  return slots;
}

/**
 * Creates or updates a character slot under `/users/{uid}/characters/slot_{idx}`.
 */
const saveQueues = new Map<string, Promise<void>>();
const lastSaveSeq = new Map<string, number>();
let saveSeqCounter = 0;

/**
 * Creates or updates a character slot under `/users/{uid}/characters/slot_{idx}`.
 *
 * Saves for the same character are serialized and ordered by a monotonic
 * sequence number, so a slow older write can never overwrite newer progress.
 * Errors are propagated to the caller instead of being swallowed.
 */
export async function saveCharacterSlot(
  uid: string,
  slot: CharacterSlotData,
  isNew: boolean,
): Promise<void> {
  const characterId = resolveCharacterId(slot.characterId);
  const queueKey = `${uid}/${characterId}`;
  const seq = ++saveSeqCounter;
  const previous = saveQueues.get(queueKey) ?? Promise.resolve();
  const run = previous.then(async () => {
    if (!shouldApplySave(lastSaveSeq.get(queueKey) ?? 0, seq)) return;
    lastSaveSeq.set(queueKey, seq);
    await writeCharacterSlot(uid, { ...slot, characterId }, isNew);
  });
  // Keep the queue alive after a failure without hiding it from this caller.
  saveQueues.set(queueKey, run.catch(() => undefined));
  return run;
}

async function writeCharacterSlot(
  uid: string,
  slot: CharacterSlotData & { characterId: string },
  isNew: boolean,
): Promise<void> {
  const slotId = `slot_${slot.slotIndex}`;
  const path = `users/${uid}/characters/${slotId}`;
  const ref = doc(db, 'users', uid, 'characters', slotId);

  const clampedName = slot.name.trim().slice(0, 24) || 'Viajante';
  const clampedX = Math.max(-590, Math.min(2590, Number(slot.posX) || 0));
  const clampedY = Math.max(-90, Math.min(290, Number(slot.posY) || 0));
  const clampedZ = Math.max(-590, Math.min(590, Number(slot.posZ) || 0));
  const fields = {
    characterId: slot.characterId,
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
  };

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        slotIndex: slot.slotIndex,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, fields);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCharacterSlot(
  uid: string,
  slotIndex: number,
  characterId?: string,
): Promise<void> {
  // Release this session's multiplayer lease first so deleting an active
  // character never leaves a dangling presence reservation behind.
  if (characterId) await clearWorldPresence(uid, characterId);
  const slotId = `slot_${slotIndex}`;
  const path = `users/${uid}/characters/${slotId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'characters', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Publishes live player transform, interior location, animation & exact held
 * item to `world_presence/{characterId}`.
 *
 * The document id is the character's permanent `characterId` — not the
 * account uid and not the slot index — so the same account can play different
 * characters in different tabs, while the Firestore rules let only one
 * `sessionId` renew a given character's lease (takeover after 5s expiry).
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
};

async function getWorldPresenceContext(): Promise<WorldPresenceContext> {
  // Presence must use the same authenticated identity as the character account.
  // A separate anonymous Firebase app made lease reads fail Firestore ownership
  // checks, after which the old fallback silently created a second avatar.
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Entre na sua conta antes de entrar no mundo online.');
  return { uid: currentUser.uid, firestore: db };
}

export async function publishWorldPresence(
  uid: string,
  characterId: string,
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
  if (presence.uid !== uid) throw new Error('A sessão mudou. Entre novamente no mundo.');
  if (!isValidCharacterId(characterId)) {
    throw new Error('Personagem sem identidade multiplayer válida. Recarregue a seleção de personagens.');
  }
  const ref = doc(presence.firestore, 'world_presence', characterId);
  const sessionId = getWorldSessionId();
  const values = {
    uid,
    characterId,
    // Kept equal to characterId for remote-avatar identity compatibility.
    playerId: characterId,
    sessionId,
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

  try {
    await claimPresenceLease(
      () => runTransaction(presence.firestore, async (transaction) => {
        // Firestore Security Rules enforce the lease using server time; this
        // read only turns the common conflict into a clear message instead of
        // a generic permission error. The rules remain the real enforcement:
        // same account + same character in another session is refused, while
        // a different character of the same account has its own document.
        const current = await transaction.get(ref);
        if (current.exists()) {
          const d = current.data();
          const ts = d.updatedAt as Timestamp | null;
          const updatedAtMs = ts?.toMillis ? ts.toMillis() : 0;
          // Released (active=false) and expired leases never block. A server
          // timestamp ahead of the local clock is skew, not proof of a live
          // session: attempt the write and let the rules decide by server
          // time, instead of locking the character for the skew duration.
          if (isPresenceHeldByOtherSession(
            { active: d.active, sessionId: d.sessionId, updatedAtMs },
            sessionId,
            Date.now(),
          )) {
            throw new Error('Este personagem já está em uso em outra sessão. Feche a outra aba/sessão ou aguarde alguns segundos e tente novamente. Personagens diferentes da mesma conta podem jogar ao mesmo tempo.');
          }
        }
        transaction.set(ref, values);
      }),
      // A released lease (active=false after pagehide/reload) used to be
      // unreadable under the rules, so the transaction above was denied
      // forever. The update rule already allows takeover of a released or
      // expired lease, so retry as a blind write: it succeeds exactly then,
      // and is still refused while another session actively holds it.
      () => setDoc(ref, { ...values, updatedAt: serverTimestamp() }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('já está em uso em outra sessão')) throw error;
    if (isPermissionDeniedError(error)) {
      throw new Error('Este personagem já está em uso em outra sessão. Feche a outra aba/sessão ou aguarde alguns segundos e tente novamente. Personagens diferentes da mesma conta podem jogar ao mesmo tempo.');
    }
    throw error;
  }
}

export async function clearWorldPresence(uid: string, characterId: string): Promise<void> {
  try {
    const presence = await getWorldPresenceContext();
    if (presence.uid !== uid || !isValidCharacterId(characterId)) return;
    const ref = doc(presence.firestore, 'world_presence', characterId);
    await runTransaction(presence.firestore, async (transaction) => {
      const current = await transaction.get(ref);
      if (!current.exists()) return;
      const d = current.data();
      const ts = d.updatedAt as Timestamp | null;
      // A stale tab must never delete a newer session's reservation.
      if (canDeletePresenceLease(
        {
          uid: String(d.uid || ''),
          characterId: String(d.characterId || characterId),
          sessionId: String(d.sessionId || ''),
          updatedAtMs: ts?.toMillis ? ts.toMillis() : 0,
        },
        getWorldSessionId(),
      )) {
        // Soft release: rules forbid deleting a characterId lease, and the
        // next session of the owning account may claim it immediately.
        transaction.update(ref, { active: false, updatedAt: serverTimestamp() });
      }
    });
  } catch (error) {
    console.warn('Could not clear this session world presence:', error);
  }
}

/**
 * Subscribes in real time (`onSnapshot`) to ALL active online players in the shared world & interiors!
 *
 * Only current-format presence documents (`world_presence/{characterId}`)
 * are displayed or counted. Legacy per-account / per-slot documents left
 * behind by pre-P0 clients are ignored, so the same account can never show
 * up duplicated in the roster. A periodic re-emit also drops players whose
 * lease stopped renewing even when no new snapshot arrives.
 */
export function subscribeWorldPresence(
  _myUid: string,
  onPlayers: (players: RemotePlayerPresence[]) => void,
): Unsubscribe {
  let unsubscribe: Unsubscribe | null = null;
  let cancelled = false;
  let pruneTimer: ReturnType<typeof setInterval> | null = null;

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
      let latestDocs: Array<{ id: string; data: Record<string, unknown> }> = [];

      const emit = () => {
        const now = Date.now();
        const remotes: RemotePlayerPresence[] = [];
        const liveIds = new Set<string>();
        for (const { id, data: d } of latestDocs) {
          const ts = d.updatedAt as Timestamp | null;
          const stamp = ts?.toMillis ? ts.toMillis() : 0;
          const known = lastChange.get(id);
          let changeAgeMs: number;
          if (!known) {
            // First sight: discard only clearly abandoned records (tolerates large skew).
            if (stamp && now - stamp > PRESENCE_ABANDONED_MS) continue;
            lastChange.set(id, { stamp, seenAt: now });
            changeAgeMs = 0;
          } else if (known.stamp !== stamp) {
            known.stamp = stamp;
            known.seenAt = now;
            changeAgeMs = 0;
          } else {
            changeAgeMs = now - known.seenAt;
          }

          // Legacy/malformed documents and this exact session never render
          // as remote players and never count toward the online total.
          // Other characters of the same account (own characterId/session)
          // remain visible, as they may legitimately play simultaneously.
          if (!isDisplayablePresence(
            {
              docId: id,
              uid: d.uid,
              characterId: d.characterId,
              playerId: d.playerId,
              sessionId: d.sessionId,
              active: d.active,
            },
            getWorldSessionId(),
            changeAgeMs,
          )) continue;
          liveIds.add(id);
          remotes.push({
            uid: String(d.uid),
            playerId: String(d.playerId),
            characterId: d.characterId as string,
            characterName: String(d.characterName || 'Viajante'),
            region: (d.region as RegionId) || 'meadow',
            location: (d.location as LocationId) || 'overworld',
            x: Number(d.x) || 0,
            y: Number(d.y) || 0,
            z: Number(d.z) || 0,
            facingAngle: Number(d.facingAngle) || 0,
            animState: (d.animState as ChibiAnimState) || 'idle',
            armorId: (d.armorId as CharacterSlotData['armorId']) || 'none',
            weaponId: (d.weaponId as HeldItemId) || 'none',
            hairTone: (d.hairTone as CharacterSlotData['hairTone']) || 'obsidian',
            eyeTone: (d.eyeTone as CharacterSlotData['eyeTone']) || 'crimson',
            active: true,
            updatedAtMs: now,
          });
        }
        for (const id of lastChange.keys()) {
          if (!liveIds.has(id) && !latestDocs.some((doc) => doc.id === id)) {
            lastChange.delete(id);
          }
        }
        onPlayers(remotes);
      };

      unsubscribe = onSnapshot(
        liveQuery,
        (snapshot) => {
          latestDocs = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            data: docSnap.data() as Record<string, unknown>,
          }));
          emit();
        },
        (error) => {
          console.error('World presence subscription failed:', error);
          handleFirestoreError(error, OperationType.LIST, 'world_presence');
        },
      );
      // Snapshots only fire on change; re-check freshness periodically so a
      // player who vanished without releasing leaves the roster on time.
      pruneTimer = setInterval(emit, 5_000);
    })
    .catch((error) => {
      console.error('Could not initialize multiplayer presence:', error);
      onPlayers([]);
    });

  return () => {
    cancelled = true;
    if (pruneTimer) clearInterval(pruneTimer);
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

/**
 * World chat (`world_chat`): global and per-region plain-text messages.
 * Sending requires an authenticated user (registered or anonymous guest)
 * holding the character's presence lease — the Firestore rules verify the
 * uid, characterId and sessionId against `world_presence/{characterId}`.
 */
export async function publishWorldChatMessage(
  uid: string,
  input: {
    characterId: string;
    characterName: string;
    scope: WorldChatScope;
    region: RegionId;
    text: string;
  },
): Promise<void> {
  const presence = await getWorldPresenceContext();
  if (presence.uid !== uid) throw new Error('A sessão mudou. Entre novamente no mundo.');
  if (!isValidCharacterId(input.characterId)) {
    throw new Error('Personagem sem identidade multiplayer válida. Recarregue a seleção de personagens.');
  }
  const validation = validateChatMessage(input.text);
  if (!validation.ok) throw new Error(validation.error);
  try {
    await addDoc(collection(db, 'world_chat'), {
      uid,
      characterId: input.characterId,
      sessionId: getWorldSessionId(),
      characterName: input.characterName.trim().slice(0, CHAT_MAX_NAME_LENGTH) || 'Viajante',
      scope: input.scope,
      region: input.region,
      text: validation.text,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Missing or insufficient permissions')) {
      throw new Error('Chat indisponível: o Firebase recusou a mensagem. As regras do chat podem ainda não estar publicadas.');
    }
    throw error;
  }
}

export function subscribeWorldChat(
  onMessages: (messages: WorldChatMessage[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const chatQuery = query(
    collection(db, 'world_chat'),
    orderBy('createdAt', 'desc'),
    limit(CHAT_HISTORY_LIMIT),
  );
  return onSnapshot(
    chatQuery,
    (snapshot) => {
      const items: WorldChatMessage[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt as Timestamp | null;
        items.push({
          id: docSnap.id,
          uid: String(d.uid || ''),
          characterId: String(d.characterId || ''),
          characterName: String(d.characterName || 'Viajante').slice(0, CHAT_MAX_NAME_LENGTH),
          scope: d.scope === 'region' ? 'region' : 'global',
          region: (d.region as RegionId) || 'meadow',
          text: String(d.text || ''),
          // Pending server timestamps sort as "now" until they resolve.
          createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
        });
      });
      items.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(items);
    },
    (error) => {
      console.error('World chat subscription failed:', error);
      onError?.(new Error('Chat indisponível no momento. As regras do chat podem ainda não estar publicadas no Firebase.'));
    },
  );
}
