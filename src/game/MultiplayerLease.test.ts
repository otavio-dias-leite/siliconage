import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESENCE_LEASE_EXPIRY_MS,
  canDeletePresenceLease,
  canWritePresenceLease,
  createCharacterId,
  isValidCharacterId,
  resolveCharacterId,
  shouldApplySave,
  withTimeout,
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
