import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeMessage, encodeMessage, makeMessage, roomForRegion } from './protocol';
import { duplicateCharacterPeers, electHost, hostValidate, type PeerInfo } from './hostElection';

const peer = (peerId: string, characterId: string, joinedAtMs = 0): PeerInfo => ({
  peerId, characterId, characterName: characterId, room: 'region:meadow',
  lastSeenMs: Date.now(), joinedAtMs,
});

test('salas por região e interior', () => {
  assert.equal(roomForRegion('meadow'), 'region:meadow');
  assert.equal(roomForRegion('magma', 'tavern'), 'interior:tavern');
  assert.equal(roomForRegion('Magma!!'), 'region:magma');
});

test('protocolo: encode/decode válido; lixo e spam rejeitados', () => {
  const m = makeMessage('chat', 'region:meadow', 'p1', 'c1', 'Otv', { text: 'oi' });
  assert.equal(decodeMessage(encodeMessage(m))?.characterName, 'Otv');
  assert.equal(decodeMessage('não é json'), null);
  assert.equal(decodeMessage(JSON.stringify({ ...m, proto: 'outro' })), null);
  const spam = makeMessage('chat', 'region:meadow', 'p1', 'c1', 'Otv', { text: 'x'.repeat(300) });
  assert.equal(decodeMessage(encodeMessage(spam)), null);
});

test('eleição de host determinística e migração quando host sai', () => {
  const peers = [peer('bbb', 'c2'), peer('aaa', 'c1'), peer('ccc', 'c3')];
  assert.equal(electHost(peers, 'region:meadow'), 'aaa');
  const semHost = peers.filter((p) => p.peerId !== 'aaa');
  assert.equal(electHost(semHost, 'region:meadow'), 'bbb');
  assert.equal(electHost([], 'region:meadow'), null);
  const expirado = [{ ...peer('aaa', 'c1'), lastSeenMs: Date.now() - 60_000 }, peer('bbb', 'c2')];
  assert.equal(electHost(expirado, 'region:meadow'), 'bbb');
});

test('mesmo personagem em dois peers: o mais novo é duplicado', () => {
  const peers = [peer('aaa', 'c1', 100), peer('bbb', 'c1', 200), peer('ccc', 'c2', 300)];
  assert.deepEqual(duplicateCharacterPeers(peers, 'region:meadow').map((p) => p.peerId), ['bbb']);
});

test('host valida combate e drops plausíveis', () => {
  assert.equal(hostValidate('combat', { damage: 42 }).ok, true);
  assert.equal(hostValidate('combat', { damage: 99999 }).ok, false);
  assert.equal(hostValidate('drop', { itemId: 'carne', quantity: 2 }).ok, true);
  assert.equal(hostValidate('drop', { quantity: 2 }).ok, false);
});
