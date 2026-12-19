import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import handler, {
  presenceLeaseConflict,
  sanitizeCharacter,
  sanitizePresence,
  verifyIdToken,
} from './db.js';

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function makeToken(payload, privateKey, kid = 'test-kid') {
  const input = `${b64url({ alg: 'RS256', kid, typ: 'JWT' })}.${b64url(payload)}`;
  const signature = sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url');
  return `${input}.${signature}`;
}

test('verifyIdToken aceita token Google/Firebase válido e recusa forjado/expirado', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const certs = { 'test-kid': publicKey.export({ type: 'spki', format: 'pem' }) };
  const nowMs = 1_800_000_000_000;
  const payload = {
    aud: 'qualified-augury-b3x0l',
    iss: 'https://securetoken.google.com/qualified-augury-b3x0l',
    sub: 'uid-123',
    email: 'o.otavio.dias.leite@gmail.com',
    email_verified: true,
    iat: Math.floor(nowMs / 1000) - 10,
    exp: Math.floor(nowMs / 1000) + 3600,
  };
  const user = verifyIdToken(makeToken(payload, privateKey), certs, { nowMs });
  assert.equal(user.uid, 'uid-123');
  assert.equal(user.emailVerified, true);

  assert.throws(
    () => verifyIdToken(makeToken({ ...payload, aud: 'outro-projeto' }, privateKey), certs, { nowMs }),
    /inválido/,
  );
  assert.throws(
    () => verifyIdToken(makeToken({ ...payload, exp: Math.floor(nowMs / 1000) - 1 }, privateKey), certs, { nowMs }),
    /inválido/,
  );
  const forged = makeToken(payload, generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey);
  assert.throws(() => verifyIdToken(forged, certs, { nowMs }), /inválido/);
});

test('lease: mesmo personagem em outra sessão bloqueia por 5s; liberado/expirado não', () => {
  const now = 100_000;
  const held = { active: true, sessionId: 'sessao-a', updatedAtMs: now - 1_000 };
  assert.equal(presenceLeaseConflict(held, 'sessao-b', now), true);
  assert.equal(presenceLeaseConflict(held, 'sessao-a', now), false);
  assert.equal(presenceLeaseConflict({ ...held, active: false }, 'sessao-b', now), false);
  assert.equal(presenceLeaseConflict({ ...held, updatedAtMs: now - 5_001 }, 'sessao-b', now), false);
  assert.equal(presenceLeaseConflict(null, 'sessao-b', now), false);
});

test('sanitizeCharacter prende valores e exige characterId válido', () => {
  const now = 1_800_000_000_000;
  const character = sanitizeCharacter('uid-1', {
    slotIndex: 1,
    characterId: 'char_12345678',
    name: '  Otv<script>  ',
    hairTone: 'roxo',
    level: 999,
    xp: -5,
    posX: 99999,
  }, now);
  assert.equal(character.ownerId, 'uid-1');
  assert.equal(character.level, 99);
  assert.equal(character.xp, 0);
  assert.equal(character.posX, 2590);
  assert.equal(character.hairTone, 'obsidian');
  assert.equal(sanitizeCharacter('uid-1', { slotIndex: 9, characterId: 'char_12345678' }, now), null);
  assert.equal(sanitizeCharacter('uid-1', { slotIndex: 0, characterId: 'x' }, now), null);
});

test('sanitizePresence exige sessão e prende coordenadas', () => {
  const presence = sanitizePresence('uid-1', {
    characterId: 'char_12345678',
    sessionId: 'sessao-a',
    characterName: 'Otv',
    x: 99999,
    animState: 'voando',
  }, 123);
  assert.equal(presence.x, 2590);
  assert.equal(presence.animState, 'idle');
  assert.equal(sanitizePresence('uid-1', { characterId: 'char_12345678' }, 123), null);
});

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; },
  };
}

test('handler: health público e POST sem login recusado', async () => {
  const health = mockRes();
  await handler({ method: 'GET', headers: {} }, health);
  assert.equal(health.body.ok, true);
  assert.equal(health.body.proto, 'siliconage-vercel-db/1');

  const denied = mockRes();
  await handler({ method: 'POST', headers: {}, body: { action: 'characters.list' } }, denied);
  assert.equal(denied.statusCode, 401);
});
