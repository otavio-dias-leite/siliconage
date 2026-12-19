/**
 * Pure multiplayer lease logic, shared by the Firebase layer and unit tests.
 *
 * Three identities are kept separate on purpose:
 * - `uid`: the account that owns the character;
 * - `characterId`: the character's permanent, globally unique identity
 *   (never the display name and never `uid + slotIndex`);
 * - `sessionId`: one browser tab/session. The same account may play
 *   different characters in different tabs, but two sessions may never
 *   control the same character at the same time.
 */

/** A lease that has not been renewed for this long may be taken over. */
export const PRESENCE_LEASE_EXPIRY_MS = 5_000;

const CHARACTER_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

export function isValidCharacterId(value: unknown): value is string {
  return typeof value === 'string' && CHARACTER_ID_PATTERN.test(value);
}

/** Creates a new permanent character identity. */
export function createCharacterId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `char_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

/**
 * Returns the character's existing permanent id, or mints one for legacy
 * saves created before `characterId` existed. Callers must persist the
 * returned id back to the character document so it stays stable.
 */
export function resolveCharacterId(existing: unknown): string {
  return isValidCharacterId(existing) ? existing : createCharacterId();
}

export interface PresenceLease {
  uid: string;
  characterId: string;
  sessionId: string;
  /** Server timestamp (ms) of the last renewal. */
  updatedAtMs: number;
  /** False after the owning session released the lease on pagehide/leave. */
  active?: boolean;
}

/**
 * Whether `incoming` may write the presence document currently held by
 * `existing` (or create it when `existing` is null).
 *
 * Renewal is allowed only for the exact same uid + characterId + sessionId.
 * A different session (even from the same account) may take over only after
 * the lease has expired. This mirrors the Firestore rules, which enforce the
 * same check with server time; the client check exists so the logic is
 * testable and so obvious conflicts fail fast with a clear message.
 */
export function canWritePresenceLease(
  existing: PresenceLease | null,
  incoming: { uid: string; characterId: string; sessionId: string },
  nowMs: number,
): boolean {
  if (!existing) return true;
  if (existing.characterId !== incoming.characterId) return false;
  // A released lease (pagehide/leave set active=false) is free immediately,
  // for any new session of the owning account — reload must not wait.
  if (existing.active === false) return existing.uid === incoming.uid;
  if (existing.uid === incoming.uid && existing.sessionId === incoming.sessionId) {
    return true;
  }
  return existing.updatedAtMs < nowMs - PRESENCE_LEASE_EXPIRY_MS;
}

/**
 * Client-side fast conflict check before attempting the lease write.
 *
 * Only a lease whose server timestamp is in the recent past of the LOCAL
 * clock blocks locally. A timestamp ahead of the local clock means clock
 * skew (server time vs browser time): blocking on it would lock the
 * character for the whole skew duration, so the write is attempted and
 * the Firestore rules — which compare against server time — decide.
 * An actively renewed second session is still refused by the rules.
 */
export function isPresenceHeldByOtherSession(
  existing: { active?: unknown; sessionId?: unknown; updatedAtMs: number } | null,
  sessionId: string,
  nowMs: number,
): boolean {
  if (!existing || existing.active !== true) return false;
  if (typeof existing.sessionId !== 'string' || existing.sessionId === sessionId) return false;
  const ageMs = nowMs - existing.updatedAtMs;
  return ageMs >= 0 && ageMs < PRESENCE_LEASE_EXPIRY_MS;
}

/** Whether an error is a Firestore permission denial. */
export function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'permission-denied' || code === 'firestore/permission-denied') return true;
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('Missing or insufficient permissions')
    || message.includes('PERMISSION_DENIED');
}

/**
 * Claims a presence lease, recovering from an unreadable released lease.
 *
 * Regression (2026-12-18): on reload, pagehide released the lease
 * (active=false), but the rules only allowed reading ACTIVE presence, so
 * the claim transaction's read was permission-denied forever and the
 * character stayed "in use in another session" for 35+ minutes. The
 * update rule already allows takeover of a released/expired lease, so a
 * blind write (no read) succeeds in exactly those cases — and is still
 * refused by the rules while another session actively holds the lease.
 */
export async function claimPresenceLease(
  claimWithRead: () => Promise<void>,
  claimBlind: () => Promise<void>,
): Promise<void> {
  try {
    await claimWithRead();
  } catch (error) {
    if (!isPermissionDeniedError(error)) throw error;
    await claimBlind();
  }
}

/**
 * The presence heartbeat may only renew the lease while actually in the
 * world. Renewing from character selection (or any other phase) would
 * keep a stale lease alive forever and lock the character out.
 */
export function shouldPublishPresenceHeartbeat(phase: string): boolean {
  return phase === 'playing';
}

/**
 * Only the session that currently owns the lease may delete it, so a stale
 * tab closing late can never remove a newer session's reservation.
 */
export function canDeletePresenceLease(
  existing: PresenceLease | null,
  sessionId: string,
): boolean {
  return Boolean(existing) && existing!.sessionId === sessionId;
}

/**
 * Monotonic save ordering: a save may be applied only if it is newer than
 * every save already issued for that character, so a slow older write can
 * never overwrite fresher progress.
 */
export function shouldApplySave(lastIssuedSeq: number, incomingSeq: number): boolean {
  return incomingSeq > lastIssuedSeq;
}

/**
 * Races a promise against a deadline. Entering the world must never hang
 * silently on a stalled presence claim: the caller surfaces the timeout as
 * a visible, retryable error instead of a dead button.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

/** How long entering the world may wait for the presence lease claim. */
export const PRESENCE_CLAIM_TIMEOUT_MS = 10_000;

/** A presence document whose last change is older than this is offline. */
export const PRESENCE_DISPLAY_STALE_MS = 20_000;

export interface PresenceDocLike {
  docId: string;
  uid?: unknown;
  characterId?: unknown;
  playerId?: unknown;
  sessionId?: unknown;
  active?: unknown;
}

/**
 * Whether a `world_presence` document uses the current characterId format.
 *
 * Legacy documents (`world_presence/{uid}` and `world_presence/{uid}_slot_N`,
 * written by pre-P0 clients) have no `characterId` matching the document id
 * and must never be displayed or counted as online: they are exactly what
 * produced duplicate roster entries (the same account appearing two or
 * three times) after the lease identity changed.
 */
export function isCurrentFormatPresence(doc: PresenceDocLike): boolean {
  return (
    doc.active === true &&
    isValidCharacterId(doc.characterId) &&
    doc.characterId === doc.docId &&
    doc.playerId === doc.docId &&
    typeof doc.sessionId === 'string' &&
    doc.sessionId.length >= 8 &&
    doc.sessionId.length <= 128 &&
    typeof doc.uid === 'string' &&
    doc.uid.length >= 1
  );
}

/**
 * Whether a presence document should be shown in the online roster / as a
 * remote avatar. `changeAgeMs` is how long ago this document last changed
 * on the local clock (comparing server timestamps with the local clock
 * breaks under clock skew, so freshness is judged by observed change).
 *
 * - Legacy or malformed documents: never displayed, never counted.
 * - This exact browser session: never displayed as a remote player. Other
 *   characters of the same account (different characterId/session) are.
 * - Expired/stale documents (no renewal within the display window): hidden.
 */
export function isDisplayablePresence(
  doc: PresenceDocLike,
  mySessionId: string,
  changeAgeMs: number,
): boolean {
  if (!isCurrentFormatPresence(doc)) return false;
  if (doc.sessionId === mySessionId) return false;
  return changeAgeMs <= PRESENCE_DISPLAY_STALE_MS;
}
