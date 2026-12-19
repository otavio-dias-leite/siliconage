import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESENCE_DISPLAY_STALE_MS,
  PRESENCE_LEASE_EXPIRY_MS,
  canDeletePresenceLease,
  canWritePresenceLease,
  claimPresenceLease,
  createCharacterId,
  isCurrentFormatPresence,
  isDisplayablePresence,
  isPermissionDeniedError,
  isPresenceHeldByOtherSession,
  isValidCharacterId,
  resolveCharacterId,
  shouldApplySave,
  shouldPublishPresenceHeartbeat,
  withTimeout,
  type PresenceDocLike,
  type PresenceLease,
} from './MultiplayerLease';

const NOW = 1_700_000_000_000;

function lease(overrides: Partial<PresenceLease> = {}): PresenceLease {
  return {
    uid: 'account-a',
    characterId: 'character-1',
    sessionId: 'session-1',
    updatedAtMs: NOW,
    ...overrides,
  };
}

test('lease expiry is five seconds', () => {
  assert.equal(PRESENCE_LEASE_EXPIRY_MS, 5_000);
});

test('character ids are valid, unique and stable once resolved', () => {
  const first = createCharacterId();
  const second = createCharacterId();
  assert.ok(isValidCharacterId(first));
  assert.notEqual(first, second);
  // A persisted id is never replaced; legacy saves without one get a fresh id.
  assert.equal(resolveCharacterId(first), first);
  assert.ok(isValidCharacterId(resolveCharacterId(undefined)));
  assert.ok(isValidCharacterId(resolveCharacterId('account-a_slot_0'.slice(0, 4))));
  assert.equal(isValidCharacterId('has spaces in it'), false);
  assert.equal(isValidCharacterId(''), false);
});

test('a free character can be claimed', () => {
  assert.equal(
    canWritePresenceLease(null, { uid: 'account-a', characterId: 'character-1', sessionId: 's1' }, NOW),
    true,
  );
});

test('the same session renews its own lease', () => {
  assert.equal(
    canWritePresenceLease(lease(), { uid: 'account-a', characterId: 'character-1', sessionId: 'session-1' }, NOW),
    true,
  );
});

test('a second tab of the same account cannot take the same character before expiry', () => {
  assert.equal(
    canWritePresenceLease(lease(), { uid: 'account-a', characterId: 'character-1', sessionId: 'session-2' }, NOW),
    false,
  );
});

test('a different account cannot take the character before expiry', () => {
  assert.equal(
    canWritePresenceLease(lease(), { uid: 'account-b', characterId: 'character-1', sessionId: 'session-9' }, NOW),
    false,
  );
});

test('another session may take over only after the five-second expiry', () => {
  const incoming = { uid: 'account-a', characterId: 'character-1', sessionId: 'session-2' };
  assert.equal(canWritePresenceLease(lease(), incoming, NOW + PRESENCE_LEASE_EXPIRY_MS), false);
  assert.equal(canWritePresenceLease(lease(), incoming, NOW + PRESENCE_LEASE_EXPIRY_MS + 1), true);
});

test('different characters of the same account do not share a lease document', () => {
  // Each characterId is its own presence document, so a second character is
  // claimed against an empty document even while the first is active.
  assert.equal(
    canWritePresenceLease(null, { uid: 'account-a', characterId: 'character-2', sessionId: 'session-2' }, NOW),
    true,
  );
  // And a lease document can never be repurposed for another character.
  assert.equal(
    canWritePresenceLease(lease(), { uid: 'account-a', characterId: 'character-2', sessionId: 'session-1' }, NOW + 60_000),
    false,
  );
});

test('only the owning session can delete the lease', () => {
  assert.equal(canDeletePresenceLease(lease(), 'session-1'), true);
  assert.equal(canDeletePresenceLease(lease(), 'session-2'), false);
  assert.equal(canDeletePresenceLease(null, 'session-1'), false);
});

test('stale saves never overwrite newer progress', () => {
  assert.equal(shouldApplySave(3, 4), true);
  assert.equal(shouldApplySave(4, 4), false);
  assert.equal(shouldApplySave(5, 4), false);
});

test('a stalled presence claim times out instead of hanging entry forever', async () => {
  await assert.rejects(
    withTimeout(new Promise(() => {}), 20, 'tempo esgotado'),
    /tempo esgotado/,
  );
  assert.equal(await withTimeout(Promise.resolve('ok'), 1_000, 'tempo esgotado'), 'ok');
});

function presenceDoc(overrides: Partial<PresenceDocLike> = {}): PresenceDocLike {
  return {
    docId: 'character-1',
    uid: 'account-a',
    characterId: 'character-1',
    playerId: 'character-1',
    sessionId: 'session-1',
    active: true,
    ...overrides,
  };
}

test('(a) same account + same character: the second session is blocked', () => {
  const existing = lease({ sessionId: 'tab-1' });
  const secondTab = { uid: 'account-a', characterId: 'character-1', sessionId: 'session-tab-2' };
  assert.equal(canWritePresenceLease(existing, secondTab, NOW), false);
  assert.equal(canWritePresenceLease(existing, secondTab, NOW + 4_999), false);
  // Only after the 5s lease expiry (other tab closed/crashed) may it enter.
  assert.equal(canWritePresenceLease(existing, secondTab, NOW + PRESENCE_LEASE_EXPIRY_MS + 1), true);
});

test('(b) same account + different characters: both sessions are allowed', () => {
  // Character 1 is actively leased by tab 1 of the account...
  const char1 = lease({ characterId: 'character-1', sessionId: 'tab-1' });
  assert.equal(
    canWritePresenceLease(char1, { uid: 'account-a', characterId: 'character-1', sessionId: 'tab-1' }, NOW),
    true,
  );
  // ...while character 2 of the SAME account claims its own document in tab 2.
  assert.equal(
    canWritePresenceLease(null, { uid: 'account-a', characterId: 'character-2', sessionId: 'session-tab-2' }, NOW),
    true,
  );
  // And each tab sees the other character as a remote player (not itself).
  assert.equal(isDisplayablePresence(presenceDoc(), 'session-tab-2', 0), true);
  assert.equal(
    isDisplayablePresence(
      presenceDoc({ docId: 'character-2', characterId: 'character-2', playerId: 'character-2', sessionId: 'session-tab-2' }),
      'session-tab-1',
      0,
    ),
    true,
  );
  // But a tab never renders its own session as a remote duplicate.
  assert.equal(isDisplayablePresence(presenceDoc({ sessionId: 'session-tab-1' }), 'session-tab-1', 0), false);
});

test('(c) legacy presence documents never count as online', () => {
  // Pre-P0 per-account document: world_presence/{uid}, no characterId.
  const legacyAccount = presenceDoc({
    docId: 'account-a', characterId: undefined, playerId: undefined, sessionId: undefined,
  });
  // Transitional per-slot document: world_presence/{uid}_slot_0.
  const legacySlot = presenceDoc({
    docId: 'account-a_slot_0', characterId: undefined, playerId: 'account-a_slot_0', sessionId: 'session-old',
  });
  for (const doc of [legacyAccount, legacySlot]) {
    assert.equal(isCurrentFormatPresence(doc), false);
    assert.equal(isDisplayablePresence(doc, 'tab-1', 0), false);
  }
  // Malformed current-format lookalikes are rejected too.
  assert.equal(isCurrentFormatPresence(presenceDoc({ playerId: 'someone-else' })), false);
  assert.equal(isCurrentFormatPresence(presenceDoc({ characterId: 'character-2' })), false);
  assert.equal(isCurrentFormatPresence(presenceDoc({ active: false })), false);
  assert.equal(isCurrentFormatPresence(presenceDoc({ sessionId: 'short' })), false);
});

test('(c) expired/stale presence is hidden and does not block entry', () => {
  assert.equal(isDisplayablePresence(presenceDoc(), 'session-tab-2', PRESENCE_DISPLAY_STALE_MS), true);
  assert.equal(isDisplayablePresence(presenceDoc(), 'session-tab-2', PRESENCE_DISPLAY_STALE_MS + 1), false);
  // An expired lease frees the character for a new session of the same account.
  const stale = lease({ updatedAtMs: NOW - PRESENCE_LEASE_EXPIRY_MS - 1 });
  assert.equal(
    canWritePresenceLease(stale, { uid: 'account-a', characterId: 'character-1', sessionId: 'session-tab-2' }, NOW),
    true,
  );
});

// --- Regression: stale lock after reload (2026-12-18, Otv blocked 35+ min) ---
// On reload, pagehide released the lease (active=false), but the rules only
// allowed reading ACTIVE presence, so the claim transaction's read was
// permission-denied forever and every re-entry said "already in use".

test('regression: reload/re-entry after pagehide release (active=false) is allowed immediately', () => {
  const released = lease({ sessionId: 'session-before-reload', active: false, updatedAtMs: NOW });
  // New tab/session of the same account, same character, no waiting at all.
  assert.equal(
    canWritePresenceLease(released, { uid: 'account-a', characterId: 'character-1', sessionId: 'session-after-reload' }, NOW),
    true,
  );
  assert.equal(
    isPresenceHeldByOtherSession(
      { active: false, sessionId: 'session-before-reload', updatedAtMs: NOW },
      'session-after-reload',
      NOW,
    ),
    false,
  );
  // A different account still cannot claim someone else's released lease.
  assert.equal(
    canWritePresenceLease(released, { uid: 'account-b', characterId: 'character-1', sessionId: 'session-x' }, NOW),
    false,
  );
});

test('regression: stale presence does not block entry after the 5s expiry', () => {
  const stale = { active: true, sessionId: 'session-vanished', updatedAtMs: NOW - 35 * 60_000 };
  assert.equal(isPresenceHeldByOtherSession(stale, 'session-new', NOW), false);
  assert.equal(
    canWritePresenceLease(
      lease({ sessionId: 'session-vanished', active: true, updatedAtMs: NOW - 35 * 60_000 }),
      { uid: 'account-a', characterId: 'character-1', sessionId: 'session-new' },
      NOW,
    ),
    true,
  );
});

test('regression: unreadable released lease recovers via blind claim write', async () => {
  // Simulates the exact production failure: transaction read denied because
  // the released (active=false) document was not readable under the rules.
  let blindWrites = 0;
  await claimPresenceLease(
    async () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); },
    async () => { blindWrites += 1; },
  );
  assert.equal(blindWrites, 1);
  assert.equal(isPermissionDeniedError(Object.assign(new Error('x'), { code: 'permission-denied' })), true);
  assert.equal(isPermissionDeniedError(new Error('network unavailable')), false);
});

test('regression: second ACTIVE session of same character stays blocked (blind write also refused)', async () => {
  const held = { active: true, sessionId: 'session-tab-1', updatedAtMs: NOW - 1_000 };
  assert.equal(isPresenceHeldByOtherSession(held, 'session-tab-2', NOW), true);
  assert.equal(
    canWritePresenceLease(
      lease({ sessionId: 'session-tab-1', active: true, updatedAtMs: NOW - 1_000 }),
      { uid: 'account-a', characterId: 'character-1', sessionId: 'session-tab-2' },
      NOW,
    ),
    false,
  );
  // If the read is denied and the rules also refuse the blind takeover
  // (lease actively held), the claim fails instead of stealing the character.
  await assert.rejects(
    claimPresenceLease(
      async () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); },
      async () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); },
    ),
    /insufficient permissions/,
  );
  // Non-permission failures are never masked by a blind retry.
  let blindWrites = 0;
  await assert.rejects(
    claimPresenceLease(
      async () => { throw new Error('Este personagem já está em uso em outra sessão.'); },
      async () => { blindWrites += 1; },
    ),
    /já está em uso/,
  );
  assert.equal(blindWrites, 0);
});

test('regression: server timestamp ahead of local clock (skew) does not lock the character', () => {
  // updatedAt 35 minutes in the local clock's future must not block locally
  // for 35 minutes; the rules decide by server time on the write attempt.
  const skewed = { active: true, sessionId: 'session-old', updatedAtMs: NOW + 35 * 60_000 };
  assert.equal(isPresenceHeldByOtherSession(skewed, 'session-new', NOW), false);
});

test('regression: heartbeat does not renew presence outside the world', () => {
  assert.equal(shouldPublishPresenceHeartbeat('playing'), true);
  for (const phase of ['title', 'auth', 'characters', 'worldmap']) {
    assert.equal(shouldPublishPresenceHeartbeat(phase), false, phase);
  }
});

test('regression: different personas of the same account remain allowed simultaneously', () => {
  // Persona 1 actively held by tab 1; persona 2 (own document) free in tab 2,
  // even if persona 1 was just released/expired — documents never interfere.
  assert.equal(
    canWritePresenceLease(null, { uid: 'account-a', characterId: 'character-2', sessionId: 'session-tab-2' }, NOW),
    true,
  );
  assert.equal(
    isPresenceHeldByOtherSession(
      { active: true, sessionId: 'session-tab-1', updatedAtMs: NOW },
      'session-tab-2',
      NOW,
    ),
    true, // same document would block; character-2 has a different document
  );
});
