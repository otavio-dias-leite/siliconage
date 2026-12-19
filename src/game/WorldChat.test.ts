import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_COOLDOWN_MS,
  CHAT_HISTORY_LIMIT,
  CHAT_MAX_TEXT_LENGTH,
  canSendChat,
  filterChatMessages,
  mergeChatMessages,
  sanitizeChatText,
  validateChatMessage,
  type WorldChatMessage,
} from './WorldChat';

function msg(overrides: Partial<WorldChatMessage> = {}): WorldChatMessage {
  return {
    id: 'm1',
    uid: 'account-a',
    characterId: 'character-1',
    characterName: 'Otv',
    scope: 'global',
    region: 'meadow',
    text: 'oi',
    createdAtMs: 1_000,
    ...overrides,
  };
}

test('chat text is sanitized: markup and control characters never survive', () => {
  assert.equal(sanitizeChatText('<script>alert(1)</script> oi'), 'alert(1) oi');
  assert.equal(sanitizeChatText('<b>negrito</b>'), 'negrito');
  assert.equal(sanitizeChatText('a\u0000b\n\nc'), 'a b c');
  assert.equal(sanitizeChatText('  muitos    espaços  '), 'muitos espaços');
});

test('chat text is truncated to the limit the rules accept', () => {
  const long = 'x'.repeat(CHAT_MAX_TEXT_LENGTH + 100);
  assert.equal(sanitizeChatText(long).length, CHAT_MAX_TEXT_LENGTH);
});

test('empty or markup-only messages are rejected with a clear error', () => {
  assert.equal(validateChatMessage('').ok, false);
  assert.equal(validateChatMessage('   ').ok, false);
  assert.equal(validateChatMessage('<br>').ok, false);
  const ok = validateChatMessage('  olá, mundo!  ');
  assert.deepEqual(ok, { ok: true, text: 'olá, mundo!' });
});

test('anti-spam cooldown blocks rapid-fire messages', () => {
  assert.equal(canSendChat(1_000, 1_000 + CHAT_COOLDOWN_MS - 1), false);
  assert.equal(canSendChat(1_000, 1_000 + CHAT_COOLDOWN_MS), true);
  assert.equal(canSendChat(0, 10_000), true);
});

test('global tab shows global messages; region tab only its own region', () => {
  const messages = [
    msg({ id: 'g1', scope: 'global', region: 'magma', createdAtMs: 3 }),
    msg({ id: 'r1', scope: 'region', region: 'meadow', createdAtMs: 1 }),
    msg({ id: 'r2', scope: 'region', region: 'magma', createdAtMs: 2 }),
  ];
  assert.deepEqual(filterChatMessages(messages, 'global', 'meadow').map((m) => m.id), ['g1']);
  assert.deepEqual(filterChatMessages(messages, 'region', 'meadow').map((m) => m.id), ['r1']);
  assert.deepEqual(filterChatMessages(messages, 'region', 'magma').map((m) => m.id), ['r2']);
});

test('history is oldest-first and capped at the limit', () => {
  const messages = Array.from({ length: CHAT_HISTORY_LIMIT + 10 }, (_, i) =>
    msg({ id: `m${i}`, createdAtMs: i }));
  const visible = filterChatMessages(messages, 'global', 'meadow');
  assert.equal(visible.length, CHAT_HISTORY_LIMIT);
  assert.equal(visible[0].id, 'm10');
  assert.equal(visible[visible.length - 1].id, `m${CHAT_HISTORY_LIMIT + 9}`);
});

test('merge never deletes a seen message when a snapshot diverges', () => {
  const seen = [msg({ id: 'a', createdAtMs: 1 }), msg({ id: 'b', createdAtMs: 2 })];
  // Snapshot from another serverless instance: only the first message.
  assert.deepEqual(mergeChatMessages(seen, [seen[0]]).map((m) => m.id), ['a', 'b']);
  // Empty snapshot (fresh instance) keeps everything.
  assert.deepEqual(mergeChatMessages(seen, []).map((m) => m.id), ['a', 'b']);
});

test('merge confirms the optimistic echo instead of duplicating it', () => {
  const optimistic = msg({ id: 'c1', createdAtMs: 5, pending: true });
  const confirmed = msg({ id: 'c1', createdAtMs: 6 });
  const merged = mergeChatMessages([optimistic], [confirmed]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].pending, false);
  assert.equal(merged[0].createdAtMs, 6);
});
