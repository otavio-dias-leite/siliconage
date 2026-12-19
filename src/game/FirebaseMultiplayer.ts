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
import firebaseConfig from '../../firebase-applet-config.json';
import {
  isDisplayablePresence,
  isValidCharacterId,
  resolveCharacterId,
  shouldApplySave,
} from './MultiplayerLease';
import { assembleCharacterSlots, type CharacterSlotDocLike } from './CharacterSlots';
import {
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

/**
 * Silicon Age data layer — Vercel is the database now.
 *
 * Firebase remains identity only (Google/email/anonymous login). Characters,
 * presence leases, chat, slimes, global state, events, personas and the admin
 * world config all go through `/api/db` on Vercel, which verifies the
 * Firebase ID token server-side. The Firestore database (shared AI quota,
 * exhausted) is no longer read or written by the game.
 *
 * Character saves are also mirrored in localStorage and re-uploaded when the
 * server copy is missing/older, so a serverless cold start can never lock a
 * player out of their own save.
 */
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const PRODUCTION_DB_URL = 'https://siliconage-flax.vercel.app/api/db';
const DB_URL = (import.meta.env.VITE_VERCEL_DB_URL as string | undefined)
  || (typeof window !== 'undefined' && /\.vercel\.app$/.test(window.location.hostname)
    ? '/api/db'
    : PRODUCTION_DB_URL);

export type Unsubscribe = () => void;

export interface VercelSnapshot {
  serverNowMs: number;
  backend: string;
  presence: Array<Record<string, unknown>>;
  slimes: WorldSlimeSyncState[];
  chat: WorldChatMessage[];
  events: WorldActionEvent[];
  globalState: WorldGlobalState;
  worldConfig: Record<string, unknown>;
  personas: Array<Record<string, unknown>>;
}

class VercelDbError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function reportDbStatus(ok: boolean, message?: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('siliconage:db-status', { detail: { ok, message } }));
}

export async function vercelDb<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
  options: { keepalive?: boolean } = {},
): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new VercelDbError('Entre na sua conta antes de entrar no mundo online.', 401);
  const token = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch(DB_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...payload }),
      keepalive: options.keepalive,
    });
  } catch {
    throw new VercelDbError('Sem conexão com o banco da Vercel.', 0, 'network');
  }
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || data.ok === false) {
    throw new VercelDbError(
      typeof data.error === 'string' ? data.error : 'O banco da Vercel recusou a operação.',
      response.status,
      typeof data.code === 'string' ? data.code : undefined,
    );
  }
  return data as T;
}

/* ------------------------------------------------------------------- auth */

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

export async function registerWithEmail(email: string, password: string, displayName: string): Promise<User> {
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
  stopSnapshotPolling();
  await signOut(auth);
}

/** Profile row in the Vercel database. Best effort: login never blocks on it. */
export async function ensureUserProfile(user: User, overrideName?: string): Promise<void> {
  try {
    await vercelDb('profile.upsert', {
      displayName: (overrideName || user.displayName || user.email?.split('@')[0] || 'Viajante').slice(0, 80),
      email: (user.email || '').slice(0, 120),
    });
    reportDbStatus(true);
  } catch (error) {
    console.warn('Could not upsert Vercel profile (login continues):', error);
  }
}

/* ------------------------------------------------------- character storage */

type StoredCharacter = CharacterSlotData & { createdAtMs?: number; updatedAtMs?: number };
interface LocalMirror {
  characters: StoredCharacter[];
  deleted: Record<string, number>;
}

const mirrorKey = (uid: string) => `siliconage.verceldb.characters.${uid}`;

function readMirror(uid: string): LocalMirror {
  try {
    const raw = localStorage.getItem(mirrorKey(uid));
    if (!raw) return { characters: [], deleted: {} };
    const parsed = JSON.parse(raw) as LocalMirror | StoredCharacter[];
    if (Array.isArray(parsed)) return { characters: parsed, deleted: {} };
    return {
      characters: Array.isArray(parsed.characters) ? parsed.characters : [],
      deleted: parsed.deleted && typeof parsed.deleted === 'object' ? parsed.deleted : {},
    };
  } catch {
    return { characters: [], deleted: {} };
  }
}

function writeMirror(uid: string, mirror: LocalMirror) {
  try {
    localStorage.setItem(mirrorKey(uid), JSON.stringify(mirror));
  } catch {
    // Storage full/blocked: the Vercel copy still stands.
  }
}

/**
 * One-time recovery for Otávio's account: his two characters were trapped in
 * the quota-exhausted Firestore. Their last observed state (2026-12-18) is
 * restored into the Vercel database the first time the account loads with no
 * characters anywhere. A local marker prevents resurrection after deletion.
 */
const RECOVERY_UID = 'vUa0VsgYrFPnr5fWnaK18eI3hiD3';
function recoveryCharacters(uid: string): StoredCharacter[] {
  if (uid !== RECOVERY_UID) return [];
  const marker = `siliconage.verceldb.recovered.${uid}`;
  try {
    if (localStorage.getItem(marker)) return [];
    localStorage.setItem(marker, String(Date.now()));
  } catch {
    return [];
  }
  const base = {
    ownerId: uid,
    hairTone: 'obsidian' as const,
    eyeTone: 'crimson' as const,
    armorId: 'none' as const,
    weaponId: 'gothic_sword' as const,
    region: 'meadow' as const,
    posX: 0,
    posY: 0,
    posZ: 0,
    updatedAtMs: Date.now(),
  };
  return [
    { ...base, slotIndex: 0, characterId: resolveCharacterId(undefined), name: 'Otávio Leite', level: 4, xp: 65, slimesDefeated: 19 },
    { ...base, slotIndex: 1, characterId: resolveCharacterId(undefined), name: 'Otv', level: 2, xp: 40, slimesDefeated: 4 },
  ];
}

function toDocLikes(characters: StoredCharacter[]): CharacterSlotDocLike[] {
  return characters.map((character) => ({
    id: `slot_${character.slotIndex}`,
    data: { ...character } as unknown as Record<string, unknown>,
  }));
}

/**
 * Loads the account's characters from the Vercel database, merged with the
 * local mirror (newest copy per slot wins; local copies the server lost are
 * re-uploaded). A total failure with no local copy throws a visible error —
 * never four silently blank slots.
 */
export async function loadCharacterSlots(uid: string): Promise<Array<CharacterSlotData | null>> {
  const mirror = readMirror(uid);
  let serverCharacters: StoredCharacter[] | null = null;
  try {
    const data = await vercelDb<{ characters: StoredCharacter[] }>('characters.list');
    serverCharacters = Array.isArray(data.characters) ? data.characters : [];
    reportDbStatus(true);
  } catch (error) {
    console.warn('Vercel character list failed, using local mirror:', error);
    reportDbStatus(false, 'Banco da Vercel indisponível: usando a cópia local dos personagens.');
  }

  const bySlot = new Map<number, StoredCharacter>();
  const consider = (character: StoredCharacter) => {
    if (!character || typeof character.slotIndex !== 'number') return;
    const deletedAt = character.characterId ? mirror.deleted[character.characterId] : undefined;
    if (deletedAt && deletedAt >= Number(character.updatedAtMs || 0)) return;
    const current = bySlot.get(character.slotIndex);
    if (!current || Number(character.updatedAtMs || 0) >= Number(current.updatedAtMs || 0)) {
      bySlot.set(character.slotIndex, { ...character, characterId: resolveCharacterId(character.characterId) });
    }
  };
  (serverCharacters || []).forEach(consider);
  mirror.characters.forEach(consider);

  let merged = [...bySlot.values()].sort((a, b) => a.slotIndex - b.slotIndex);
  if (merged.length === 0) {
    const recovered = recoveryCharacters(uid);
    if (recovered.length) merged = recovered;
  }

  if (serverCharacters === null && merged.length === 0) {
    throw new Error('Não foi possível carregar os personagens da sua conta no banco da Vercel. Verifique sua conexão e toque em Tentar novamente — seus personagens não foram apagados.');
  }

  writeMirror(uid, { characters: merged, deleted: mirror.deleted });

  if (serverCharacters !== null) {
    const serverBySlot = new Map(serverCharacters.map((c) => [c.slotIndex, c]));
    for (const character of merged) {
      const serverCopy = serverBySlot.get(character.slotIndex);
      if (!serverCopy || serverCopy.characterId !== character.characterId
        || Number(character.updatedAtMs || 0) > Number(serverCopy.updatedAtMs || 0)) {
        void vercelDb('characters.save', { character, isNew: !serverCopy })
          .catch((error) => console.warn('Could not re-upload character to Vercel:', error));
      }
    }
    for (const serverCopy of serverCharacters) {
      const deletedAt = serverCopy.characterId ? mirror.deleted[serverCopy.characterId] : undefined;
      if (deletedAt && deletedAt >= Number(serverCopy.updatedAtMs || 0)) {
        void vercelDb('characters.delete', {
          slotIndex: serverCopy.slotIndex,
          characterId: serverCopy.characterId,
        }).catch(() => undefined);
      }
    }
  }

  return assembleCharacterSlots(uid, toDocLikes(merged));
}

const saveQueues = new Map<string, Promise<void>>();
const lastSaveSeq = new Map<string, number>();
let saveSeqCounter = 0;

/**
 * Saves a character to the Vercel database (serialized per character, ordered
 * by sequence) and to the local mirror first, so progress survives even if
 * the request fails.
 */
export async function saveCharacterSlot(uid: string, slot: CharacterSlotData, isNew: boolean): Promise<void> {
  const characterId = resolveCharacterId(slot.characterId);
  const queueKey = `${uid}/${characterId}`;
  const seq = ++saveSeqCounter;
  const previous = saveQueues.get(queueKey) ?? Promise.resolve();
  const run = previous.then(async () => {
    if (!shouldApplySave(lastSaveSeq.get(queueKey) ?? 0, seq)) return;
    lastSaveSeq.set(queueKey, seq);

    const stored: StoredCharacter = {
      ...slot,
      ownerId: uid,
      characterId,
      name: slot.name.trim().slice(0, 24) || 'Viajante',
      level: Math.max(1, Math.min(99, Math.round(slot.level))),
      xp: Math.max(0, Math.min(9_999_999, Math.round(slot.xp))),
      slimesDefeated: Math.max(0, Math.min(999_999, Math.round(slot.slimesDefeated))),
      posX: Math.max(-590, Math.min(2590, Number(slot.posX) || 0)),
      posY: Math.max(-90, Math.min(290, Number(slot.posY) || 0)),
      posZ: Math.max(-590, Math.min(590, Number(slot.posZ) || 0)),
      updatedAtMs: Date.now(),
    };

    const mirror = readMirror(uid);
    const characters = mirror.characters.filter((c) => c.slotIndex !== stored.slotIndex);
    characters.push(stored);
    const deleted = { ...mirror.deleted };
    delete deleted[characterId];
    writeMirror(uid, { characters, deleted });

    try {
      const data = await vercelDb<{ character: StoredCharacter }>('characters.save', { character: stored, isNew });
      if (data.character) {
        const fresh = readMirror(uid);
        writeMirror(uid, {
          characters: fresh.characters.map((c) => (c.slotIndex === stored.slotIndex ? data.character : c)),
          deleted: fresh.deleted,
        });
      }
      reportDbStatus(true);
    } catch (error) {
      console.warn('Character saved locally; Vercel upload pending:', error);
      reportDbStatus(false, 'Progresso salvo neste aparelho; o banco da Vercel não respondeu agora.');
    }
  });
  saveQueues.set(queueKey, run.catch(() => undefined));
  return run;
}

export async function deleteCharacterSlot(uid: string, slotIndex: number, characterId?: string): Promise<void> {
  if (characterId) await clearWorldPresence(uid, characterId);
  const mirror = readMirror(uid);
  const target = mirror.characters.find((c) => c.slotIndex === slotIndex);
  const deletedId = characterId || target?.characterId;
  writeMirror(uid, {
    characters: mirror.characters.filter((c) => c.slotIndex !== slotIndex),
    deleted: deletedId ? { ...mirror.deleted, [deletedId]: Date.now() } : mirror.deleted,
  });
  try {
    await vercelDb('characters.delete', { slotIndex, characterId: deletedId });
    reportDbStatus(true);
  } catch (error) {
    console.warn('Character deleted locally; Vercel delete pending:', error);
    reportDbStatus(false, 'Personagem apagado neste aparelho; a exclusão na Vercel ficou pendente.');
  }
}

/* ------------------------------------------------------------- world sync */

let cachedWorldSessionId: string | null = null;
export function getWorldSessionId(): string {
  if (cachedWorldSessionId) return cachedWorldSessionId;
  cachedWorldSessionId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return cachedWorldSessionId;
}

type SnapshotListener = {
  cb: (snapshot: VercelSnapshot) => void;
  onError?: (error: Error) => void;
};
const snapshotListeners = new Set<SnapshotListener>();
let snapshotTimer: ReturnType<typeof setInterval> | null = null;
let snapshotInFlight = false;

function dispatchSnapshot(snapshot: VercelSnapshot) {
  for (const listener of snapshotListeners) {
    try { listener.cb(snapshot); } catch (error) { console.error('Snapshot listener failed:', error); }
  }
}

async function pollSnapshot() {
  if (snapshotInFlight || !auth.currentUser || snapshotListeners.size === 0) return;
  snapshotInFlight = true;
  try {
    const data = await vercelDb<{ snapshot: VercelSnapshot }>('world.snapshot');
    if (data.snapshot) dispatchSnapshot(data.snapshot);
    reportDbStatus(true);
  } catch (error) {
    const err = error instanceof Error ? error : new Error('Banco da Vercel indisponível.');
    for (const listener of snapshotListeners) listener.onError?.(err);
  } finally {
    snapshotInFlight = false;
  }
}

function stopSnapshotPolling() {
  if (snapshotTimer) clearInterval(snapshotTimer);
  snapshotTimer = null;
}

/**
 * One shared poller feeds presence, slimes, global state, events, chat,
 * personas and world config — a single request every 2.5s per player, plus
 * the snapshot returned by each presence heartbeat while in the world.
 */
export function subscribeVercelSnapshot(
  cb: (snapshot: VercelSnapshot) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const listener: SnapshotListener = { cb, onError };
  snapshotListeners.add(listener);
  if (!snapshotTimer) snapshotTimer = setInterval(() => { void pollSnapshot(); }, 2_500);
  void pollSnapshot();
  return () => {
    snapshotListeners.delete(listener);
    if (snapshotListeners.size === 0) stopSnapshotPolling();
  };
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
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('A sessão mudou. Entre novamente no mundo.');
  }
  if (!isValidCharacterId(characterId)) {
    throw new Error('Personagem sem identidade multiplayer válida. Recarregue a seleção de personagens.');
  }
  try {
    const result = await vercelDb<{ snapshot?: VercelSnapshot }>('presence.publish', {
      presence: {
        characterId,
        sessionId: getWorldSessionId(),
        characterName: data.characterName.trim().slice(0, 24) || 'Viajante',
        region: data.region,
        location: data.location,
        x: Number(data.x.toFixed(2)),
        y: Number(data.y.toFixed(2)),
        z: Number(data.z.toFixed(2)),
        facingAngle: Number(data.facingAngle.toFixed(3)),
        animState: data.animState,
        armorId: data.armorId,
        weaponId: data.weaponId,
        hairTone: data.hairTone,
        eyeTone: data.eyeTone,
      },
    });
    if (result.snapshot) dispatchSnapshot(result.snapshot);
    reportDbStatus(true);
  } catch (error) {
    // A lease conflict is real and must block entry; a network failure must
    // not — the game processes locally/federated and presence retries on the
    // next heartbeat.
    if (error instanceof VercelDbError && error.code === 'character_in_use') throw error;
    console.warn('Presence publish failed (playing locally, will retry):', error);
    reportDbStatus(false, 'Presença online indisponível agora; jogando localmente.');
  }
}

export async function clearWorldPresence(uid: string, characterId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidCharacterId(characterId)) return;
  try {
    await vercelDb('presence.clear', { characterId, sessionId: getWorldSessionId() }, { keepalive: true });
  } catch (error) {
    console.warn('Could not clear this session world presence:', error);
  }
}

export function subscribeWorldPresence(
  _myUid: string,
  onPlayers: (players: RemotePlayerPresence[]) => void,
): Unsubscribe {
  return subscribeVercelSnapshot((snapshot) => {
    const remotes: RemotePlayerPresence[] = [];
    for (const d of snapshot.presence) {
      const ageMs = snapshot.serverNowMs - Number(d.updatedAtMs || 0);
      if (!isDisplayablePresence(
        {
          docId: String(d.characterId || ''),
          uid: d.uid,
          characterId: d.characterId,
          playerId: d.playerId,
          sessionId: d.sessionId,
          active: d.active,
        },
        getWorldSessionId(),
        ageMs,
      )) continue;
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
        updatedAtMs: Date.now(),
      });
    }
    onPlayers(remotes);
  });
}

export async function publishWorldSlimeState(_uid: string, characterName: string, slime: WorldSlimeSyncState): Promise<void> {
  await vercelDb('slimes.publish', { characterName, slime });
}

export function subscribeWorldSlimes(onSlimes: (slimes: WorldSlimeSyncState[]) => void): Unsubscribe {
  return subscribeVercelSnapshot((snapshot) => onSlimes(snapshot.slimes || []));
}

export function subscribeWorldGlobalState(onState: (state: WorldGlobalState) => void): Unsubscribe {
  return subscribeVercelSnapshot((snapshot) => {
    if (snapshot.globalState) onState(snapshot.globalState);
  });
}

export async function publishWorldGlobalState(
  _uid: string,
  characterName: string,
  next: { beaconColor: BeaconColorId; totalSlimesSlain: number; tavernCheersCount: number; lastActionText: string },
): Promise<void> {
  await vercelDb('global.publish', { characterName, state: next });
}

export async function publishWorldActionEvent(
  _uid: string,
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
  await vercelDb('events.publish', { event });
}

export function subscribeWorldActionEvents(onEvents: (events: WorldActionEvent[]) => void): Unsubscribe {
  return subscribeVercelSnapshot((snapshot) => onEvents((snapshot.events || []).slice(0, 8)));
}

/**
 * World chat: global and per-region. The Vercel database only accepts a
 * message from the session currently holding the character's presence lease.
 */
export async function publishWorldChatMessage(
  uid: string,
  input: { characterId: string; characterName: string; scope: WorldChatScope; region: RegionId; text: string; clientMessageId?: string },
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('A sessão mudou. Entre novamente no mundo.');
  }
  if (!isValidCharacterId(input.characterId)) {
    throw new Error('Personagem sem identidade multiplayer válida. Recarregue a seleção de personagens.');
  }
  const validation = validateChatMessage(input.text);
  if (!validation.ok) throw new Error(validation.error);
  const result = await vercelDb<{ snapshot?: VercelSnapshot }>('chat.send', {
    characterId: input.characterId,
    sessionId: getWorldSessionId(),
    characterName: input.characterName.trim().slice(0, CHAT_MAX_NAME_LENGTH) || 'Viajante',
    scope: input.scope,
    region: input.region,
    text: validation.text,
    clientMessageId: input.clientMessageId,
  });
  if (result.snapshot) dispatchSnapshot(result.snapshot);
}

export function subscribeWorldChat(
  onMessages: (messages: WorldChatMessage[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeVercelSnapshot(
    (snapshot) => onMessages(snapshot.chat || []),
    onError
      ? () => onError(new Error('Chat indisponível no momento. O banco da Vercel não respondeu.'))
      : undefined,
  );
}
