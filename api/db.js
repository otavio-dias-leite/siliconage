/**
 * Silicon Age database on Vercel.
 *
 * Firebase is now identity only (Google/email/anonymous Auth). Every game
 * collection lives behind this Vercel Function:
 *   profiles, characters, presence leases, chat, slimes, global state,
 *   world events, persona templates and the admin world config.
 *
 * Durable storage: when Vercel KV / Upstash env vars are present
 * (KV_REST_API_URL + KV_REST_API_TOKEN, or the UPSTASH_REDIS_REST_* pair)
 * collections are stored there and survive function restarts/instances.
 * Without them the function keeps an in-process store so the game works
 * immediately; the client also mirrors character saves in localStorage and
 * re-uploads them, so a cold start never locks a player out of their save.
 *
 * Auth: the client sends its Firebase ID token. It is verified here against
 * Google's public securetoken certificates (signature, issuer, audience,
 * expiry) — no service-account secret is needed and a forged uid is refused.
 */
import { createVerify } from 'node:crypto';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'qualified-augury-b3x0l';
const ADMIN_EMAIL = 'o.otavio.dias.leite@gmail.com';
const PRESENCE_LEASE_MS = 5_000;
const PRESENCE_VISIBLE_MS = 20_000;
const CHAT_LIMIT = 50;
const CHAT_COOLDOWN_MS = 1_500;
const EVENT_LIMIT = 25;
const MAX_BODY_BYTES = 1_200_000;

const REGIONS = ['meadow', 'magma', 'mountains', 'beach'];
const LOCATIONS = ['overworld', 'tavern', 'blacksmith', 'alchemist', 'house', 'train_meadow', 'train_magma', 'zeppelin_mountains', 'ship_beach'];
const HAIR = ['obsidian', 'ash', 'crimson', 'ivory'];
const EYES = ['crimson', 'cyan', 'amber', 'emerald'];
const ARMOR = ['none', 'gothic_plate'];
const WEAPONS = ['none', 'gothic_sword', 'silicon_blade', 'forge_hammer', 'silicon_staff', 'mead_mug', 'health_potion'];
const ANIM = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'dash', 'attack'];
const BEACON = ['cyan', 'crimson', 'amber', 'emerald'];
const EVENT_KINDS = ['slime_kill', 'tavern_round', 'beacon_pulse', 'player_join'];

const DEFAULT_PERSONAS = [
  { id: 'cavaleiro', name: 'Cavaleiro da Pradaria', description: 'Espada e armadura gótica, pronto para a Vila da Pradaria.', hairTone: 'obsidian', eyeTone: 'crimson', armorId: 'gothic_plate', weaponId: 'gothic_sword' },
  { id: 'mago', name: 'Mago de Silício', description: 'Cajado de silício e olhos ciano de quem lê circuitos.', hairTone: 'ivory', eyeTone: 'cyan', armorId: 'none', weaponId: 'silicon_staff' },
  { id: 'ladino', name: 'Ladino da Sombra', description: 'Lâmina curta, passo leve e olhar âmbar.', hairTone: 'ash', eyeTone: 'amber', armorId: 'none', weaponId: 'silicon_blade' },
  { id: 'ferreiro', name: 'Ferreiro da Forja', description: 'Martelo de forja e coração de magma.', hairTone: 'crimson', eyeTone: 'emerald', armorId: 'none', weaponId: 'forge_hammer' },
];

const DEFAULT_GLOBAL = {
  beaconColor: 'cyan',
  totalSlimesSlain: 0,
  tavernCheersCount: 0,
  lastHeroUid: '',
  lastHeroName: 'Mundo',
  lastActionText: 'O Farol Silícico aguarda os viajantes.',
  updatedAtMs: 0,
};

/* ------------------------------------------------------------------ utils */

function pick(value, allowed, fallback) {
  return typeof value === 'string' && allowed.includes(value) ? value : fallback;
}
function str(value, max, fallback = '') {
  const clean = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
  return (clean || fallback).slice(0, max);
}
function num(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}
function int(value, fallback, min, max) {
  return Math.round(num(value, fallback, min, max));
}
function isCharacterId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(value);
}

export function sanitizeCharacter(uid, raw, now) {
  const slotIndex = Number(raw?.slotIndex);
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 3 || !isCharacterId(raw?.characterId)) return null;
  return {
    ownerId: uid,
    slotIndex,
    characterId: raw.characterId,
    name: str(raw.name, 24, 'Viajante'),
    hairTone: pick(raw.hairTone, HAIR, 'obsidian'),
    eyeTone: pick(raw.eyeTone, EYES, 'crimson'),
    armorId: pick(raw.armorId, ARMOR, 'none'),
    weaponId: pick(raw.weaponId, WEAPONS, 'gothic_sword'),
    region: pick(raw.region, REGIONS, 'meadow'),
    level: int(raw.level, 1, 1, 99),
    xp: int(raw.xp, 0, 0, 9_999_999),
    slimesDefeated: int(raw.slimesDefeated, 0, 0, 999_999),
    posX: num(raw.posX, 0, -590, 2590),
    posY: num(raw.posY, 0, -90, 290),
    posZ: num(raw.posZ, 0, -590, 590),
    createdAtMs: int(raw.createdAtMs, now, 0, now),
    updatedAtMs: now,
  };
}

export function sanitizePresence(uid, raw, now) {
  if (!isCharacterId(raw?.characterId) || !str(raw?.sessionId, 80)) return null;
  return {
    uid,
    characterId: raw.characterId,
    playerId: raw.characterId,
    sessionId: str(raw.sessionId, 80),
    characterName: str(raw.characterName, 24, 'Viajante'),
    region: pick(raw.region, REGIONS, 'meadow'),
    location: pick(raw.location, LOCATIONS, 'overworld'),
    x: num(raw.x, 0, -590, 2590),
    y: num(raw.y, 0, -90, 290),
    z: num(raw.z, 0, -590, 590),
    facingAngle: num(raw.facingAngle, 0, -9.9, 9.9),
    animState: pick(raw.animState, ANIM, 'idle'),
    armorId: pick(raw.armorId, ARMOR, 'none'),
    weaponId: pick(raw.weaponId, WEAPONS, 'none'),
    hairTone: pick(raw.hairTone, HAIR, 'obsidian'),
    eyeTone: pick(raw.eyeTone, EYES, 'crimson'),
    active: true,
    updatedAtMs: now,
  };
}

/** Same rule as before: one session per character; takeover after 5s. */
export function presenceLeaseConflict(existing, sessionId, now) {
  if (!existing || existing.active === false) return false;
  if (existing.sessionId === sessionId) return false;
  return now - Number(existing.updatedAtMs || 0) < PRESENCE_LEASE_MS;
}

function sanitizeChatText(value) {
  return str(value, 240).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 240);
}

/* ------------------------------------------------------------- auth (JWT) */

let certCache = { certs: null, expiresAtMs: 0 };

async function googleCerts() {
  if (certCache.certs && Date.now() < certCache.expiresAtMs) return certCache.certs;
  const res = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!res.ok) throw new Error('Não foi possível validar o login agora.');
  const certs = await res.json();
  const maxAge = /max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
  certCache = { certs, expiresAtMs: Date.now() + (maxAge ? Number(maxAge[1]) * 1000 : 3_600_000) };
  return certs;
}

function base64UrlJson(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

/** Verifies a Firebase ID token. Exported for tests with injected certs. */
export function verifyIdToken(token, certs, { projectId = PROJECT_ID, nowMs = Date.now() } = {}) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('Login inválido.');
  const header = base64UrlJson(parts[0]);
  const payload = base64UrlJson(parts[1]);
  if (header.alg !== 'RS256' || !certs?.[header.kid]) throw new Error('Login inválido.');
  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  const ok = verifier.verify(certs[header.kid], Buffer.from(parts[2], 'base64url'));
  const nowSec = Math.floor(nowMs / 1000);
  if (!ok
    || payload.aud !== projectId
    || payload.iss !== `https://securetoken.google.com/${projectId}`
    || !payload.sub
    || Number(payload.exp) <= nowSec
    || Number(payload.iat) > nowSec + 300) {
    throw new Error('Login expirado ou inválido. Entre novamente.');
  }
  return {
    uid: String(payload.sub),
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : '',
    anonymous: payload.firebase?.sign_in_provider === 'anonymous',
  };
}

async function authenticate(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1];
  if (!token) throw Object.assign(new Error('Entre na sua conta para usar o banco da Vercel.'), { status: 401 });
  try {
    return verifyIdToken(token, await googleCerts());
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error('Login inválido.'), { status: 401 });
  }
}

/* ----------------------------------------------------------------- store */

const memory = globalThis.__siliconAgeVercelDb || (globalThis.__siliconAgeVercelDb = {
  hashes: new Map(), // key -> Map(field -> json string)
  lists: new Map(), // key -> json string[]
  values: new Map(), // key -> json string
});

let kvDisabled = false;
function kvConfig() {
  if (kvDisabled) return null;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}
export function storageBackend() {
  return kvConfig() ? 'vercel-kv' : 'vercel-memory';
}

async function kvCommand(command) {
  const config = kvConfig();
  if (!config) return { memory: true };
  try {
    const res = await fetch(config.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${config.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(command),
    });
    if (!res.ok) throw new Error(`KV ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(String(data.error));
    return { result: data.result };
  } catch (error) {
    // Availability first: a broken KV config must not lock the game again.
    console.error('Vercel KV indisponível, usando memória da função:', error);
    kvDisabled = true;
    return { memory: true };
  }
}

function memHash(key) {
  if (!memory.hashes.has(key)) memory.hashes.set(key, new Map());
  return memory.hashes.get(key);
}
async function hashGetAll(key) {
  const kv = await kvCommand(['HGETALL', key]);
  if (!kv.memory) {
    const out = {};
    const flat = Array.isArray(kv.result) ? kv.result : [];
    for (let i = 0; i + 1 < flat.length; i += 2) out[flat[i]] = flat[i + 1];
    return out;
  }
  return Object.fromEntries(memHash(key));
}
async function hashGet(key, field) {
  const kv = await kvCommand(['HGET', key, field]);
  if (!kv.memory) return kv.result ?? null;
  return memHash(key).get(field) ?? null;
}
async function hashSet(key, field, value) {
  const kv = await kvCommand(['HSET', key, field, value]);
  if (kv.memory) memHash(key).set(field, value);
}
async function hashDel(key, field) {
  const kv = await kvCommand(['HDEL', key, field]);
  if (kv.memory) memHash(key).delete(field);
}
async function listPush(key, value, limit) {
  const kv = await kvCommand(['RPUSH', key, value]);
  if (!kv.memory) {
    await kvCommand(['LTRIM', key, String(-limit), '-1']);
    return;
  }
  const list = memory.lists.get(key) || [];
  list.push(value);
  memory.lists.set(key, list.slice(-limit));
}
async function listAll(key) {
  const kv = await kvCommand(['LRANGE', key, '0', '-1']);
  if (!kv.memory) return Array.isArray(kv.result) ? kv.result : [];
  return [...(memory.lists.get(key) || [])];
}
async function valueGet(key) {
  const kv = await kvCommand(['GET', key]);
  if (!kv.memory) return kv.result ?? null;
  return memory.values.get(key) ?? null;
}
async function valueSet(key, value) {
  const kv = await kvCommand(['SET', key, value]);
  if (kv.memory) memory.values.set(key, value);
}

const parse = (raw, fallback = null) => {
  try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
};
const parseAll = (hash) => Object.values(hash).map((raw) => parse(raw)).filter(Boolean);

async function snapshot(now) {
  const [presenceHash, slimesHash, chatRaw, eventsRaw, globalRaw, configRaw, personasHash] = await Promise.all([
    hashGetAll('sa:presence'),
    hashGetAll('sa:slimes'),
    listAll('sa:chat'),
    listAll('sa:events'),
    valueGet('sa:global'),
    valueGet('sa:world_config'),
    hashGetAll('sa:personas'),
  ]);
  const personas = parseAll(personasHash);
  return {
    serverNowMs: now,
    backend: storageBackend(),
    presence: parseAll(presenceHash).filter((p) => p.active !== false && now - Number(p.updatedAtMs || 0) <= PRESENCE_VISIBLE_MS),
    slimes: parseAll(slimesHash),
    chat: chatRaw.map((raw) => parse(raw)).filter(Boolean).slice(-CHAT_LIMIT),
    events: eventsRaw.map((raw) => parse(raw)).filter(Boolean).slice(-EVENT_LIMIT).reverse(),
    globalState: parse(globalRaw, DEFAULT_GLOBAL),
    worldConfig: parse(configRaw, {}),
    personas: personas.length ? personas : DEFAULT_PERSONAS,
  };
}

/* ---------------------------------------------------------------- handler */

function fail(res, status, message, code) {
  return res.status(status).json({ ok: false, error: message, ...(code ? { code } : {}) });
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  res.setHeader('access-control-allow-headers', 'authorization,content-type');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const now = Date.now();
  if (req.method === 'GET') {
    return res.json({ ok: true, proto: 'siliconage-vercel-db/1', backend: storageBackend(), serverNowMs: now });
  }
  if (req.method !== 'POST') return fail(res, 405, 'Método não suportado.');
  if (Number(req.headers?.['content-length'] || 0) > MAX_BODY_BYTES) return fail(res, 413, 'Dados grandes demais.');

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return fail(res, 400, 'JSON inválido.');
  }

  let user;
  try {
    user = await authenticate(req);
  } catch (error) {
    return fail(res, error.status || 401, error.message);
  }

  try {
    switch (body.action) {
      case 'profile.upsert': {
        const previous = parse(await hashGet('sa:profiles', user.uid), {});
        const profile = {
          uid: user.uid,
          displayName: str(body.displayName || user.name, 80, 'Viajante'),
          email: str(body.email || user.email, 120),
          createdAtMs: previous.createdAtMs || now,
          updatedAtMs: now,
        };
        await hashSet('sa:profiles', user.uid, JSON.stringify(profile));
        return res.json({ ok: true, profile, backend: storageBackend() });
      }

      case 'characters.list': {
        const docs = parseAll(await hashGetAll(`sa:characters:${user.uid}`))
          .filter((doc) => doc.ownerId === user.uid)
          .sort((a, b) => a.slotIndex - b.slotIndex);
        return res.json({ ok: true, characters: docs, backend: storageBackend(), serverNowMs: now });
      }

      case 'characters.save': {
        const character = sanitizeCharacter(user.uid, body.character, now);
        if (!character) return fail(res, 400, 'Personagem inválido.');
        const key = `sa:characters:${user.uid}`;
        const previous = parse(await hashGet(key, `slot_${character.slotIndex}`));
        if (previous?.characterId && previous.characterId !== character.characterId && body.isNew !== true) {
          // A progress save must never silently replace another character.
          return fail(res, 409, 'Este slot já tem outro personagem. Recarregue a seleção.', 'slot_conflict');
        }
        if (previous?.createdAtMs) character.createdAtMs = previous.createdAtMs;
        await hashSet(key, `slot_${character.slotIndex}`, JSON.stringify(character));
        return res.json({ ok: true, character, backend: storageBackend() });
      }

      case 'characters.delete': {
        const slotIndex = Number(body.slotIndex);
        if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 3) return fail(res, 400, 'Slot inválido.');
        await hashDel(`sa:characters:${user.uid}`, `slot_${slotIndex}`);
        if (isCharacterId(body.characterId)) {
          const presence = parse(await hashGet('sa:presence', body.characterId));
          if (presence?.uid === user.uid) await hashDel('sa:presence', body.characterId);
        }
        return res.json({ ok: true, backend: storageBackend() });
      }

      case 'presence.publish': {
        const presence = sanitizePresence(user.uid, body.presence, now);
        if (!presence) return fail(res, 400, 'Presença inválida.');
        const existing = parse(await hashGet('sa:presence', presence.characterId));
        if (existing && existing.uid !== user.uid && presenceLeaseConflict(existing, presence.sessionId, now)) {
          return fail(res, 409, 'Este personagem já está em uso em outra sessão.', 'character_in_use');
        }
        if (presenceLeaseConflict(existing, presence.sessionId, now)) {
          return fail(res, 409,
            'Este personagem já está em uso em outra sessão. Feche a outra aba/sessão ou aguarde alguns segundos e tente novamente. Personagens diferentes da mesma conta podem jogar ao mesmo tempo.',
            'character_in_use');
        }
        await hashSet('sa:presence', presence.characterId, JSON.stringify(presence));
        return res.json({ ok: true, snapshot: await snapshot(now) });
      }

      case 'presence.clear': {
        if (!isCharacterId(body.characterId)) return res.json({ ok: true });
        const existing = parse(await hashGet('sa:presence', body.characterId));
        if (existing?.uid === user.uid && existing.sessionId === str(body.sessionId, 80)) {
          await hashSet('sa:presence', body.characterId,
            JSON.stringify({ ...existing, active: false, updatedAtMs: now }));
        }
        return res.json({ ok: true });
      }

      case 'world.snapshot':
        return res.json({ ok: true, snapshot: await snapshot(now) });

      case 'chat.send': {
        const characterId = body.characterId;
        const sessionId = str(body.sessionId, 80);
        const text = sanitizeChatText(body.text);
        if (!isCharacterId(characterId) || !text) return fail(res, 400, 'Mensagem inválida.');
        const presence = parse(await hashGet('sa:presence', characterId));
        if (!presence || presence.uid !== user.uid || presence.sessionId !== sessionId
          || presence.active === false || now - Number(presence.updatedAtMs || 0) > PRESENCE_VISIBLE_MS) {
          return fail(res, 403, 'Entre no mundo com este personagem para usar o chat.', 'not_in_world');
        }
        const previous = (await listAll('sa:chat')).map((raw) => parse(raw)).filter(Boolean);
        // Idempotente: o cliente gera o id (echo otimista); reenvio do
        // mesmo id devolve a mensagem existente sem duplicar.
        const clientId = typeof body.clientMessageId === 'string'
          && /^[A-Za-z0-9_-]{8,80}$/.test(body.clientMessageId) ? body.clientMessageId : null;
        const already = clientId ? previous.find((m) => m.id === clientId) : null;
        if (already) return res.json({ ok: true, message: already, snapshot: await snapshot(now) });
        const lastMine = [...previous].reverse().find((m) => m.characterId === characterId);
        if (lastMine && now - Number(lastMine.createdAtMs || 0) < CHAT_COOLDOWN_MS) {
          return fail(res, 429, 'Aguarde um instante antes de enviar outra mensagem.', 'chat_cooldown');
        }
        const message = {
          id: clientId || `msg_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
          uid: user.uid,
          characterId,
          characterName: str(body.characterName || presence.characterName, 24, 'Viajante'),
          scope: body.scope === 'region' ? 'region' : 'global',
          region: pick(body.region, REGIONS, presence.region || 'meadow'),
          text,
          createdAtMs: now,
        };
        await listPush('sa:chat', JSON.stringify(message), CHAT_LIMIT);
        return res.json({ ok: true, message, snapshot: await snapshot(now) });
      }

      case 'slimes.publish': {
        const raw = body.slime || {};
        const slimeId = str(raw.slimeId, 80);
        if (!slimeId) return fail(res, 400, 'Slime inválido.');
        const slime = {
          slimeId,
          region: pick(raw.region, REGIONS, 'meadow'),
          hp: num(raw.hp, 0, 0, 20),
          maxHp: int(raw.maxHp, 3, 1, 20),
          respawnAtMs: int(raw.respawnAtMs, 0, 0, now + 86_400_000),
          lastHitByUid: user.uid,
          lastHitByName: str(body.characterName, 24, 'Viajante'),
          hitSeq: int(raw.hitSeq, 0, 0, 999_999_999),
          x: num(raw.x, 0, -590, 590),
          z: num(raw.z, 0, -590, 590),
          updatedAtMs: now,
        };
        await hashSet('sa:slimes', slimeId, JSON.stringify(slime));
        return res.json({ ok: true, slime });
      }

      case 'global.publish': {
        const raw = body.state || {};
        const state = {
          beaconColor: pick(raw.beaconColor, BEACON, 'cyan'),
          totalSlimesSlain: int(raw.totalSlimesSlain, 0, 0, 99_999_999),
          tavernCheersCount: int(raw.tavernCheersCount, 0, 0, 99_999_999),
          lastHeroUid: user.uid,
          lastHeroName: str(body.characterName, 24, 'Mundo'),
          lastActionText: str(raw.lastActionText, 96, 'Ação no mundo'),
          updatedAtMs: now,
        };
        await valueSet('sa:global', JSON.stringify(state));
        return res.json({ ok: true, state });
      }

      case 'events.publish': {
        const raw = body.event || {};
        const event = {
          id: `ev_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
          actorUid: user.uid,
          actorName: str(raw.actorName, 24, 'Viajante'),
          kind: pick(raw.kind, EVENT_KINDS, 'beacon_pulse'),
          region: pick(raw.region, REGIONS, 'meadow'),
          location: pick(raw.location, LOCATIONS, 'overworld'),
          x: num(raw.x, 0, -590, 2590),
          z: num(raw.z, 0, -590, 590),
          message: str(raw.message, 100),
          accentHex: str(raw.accentHex, 12, '#22d3ee'),
          createdAtMs: now,
        };
        await listPush('sa:events', JSON.stringify(event), EVENT_LIMIT);
        return res.json({ ok: true, event });
      }

      case 'worldConfig.save': {
        if (!user.emailVerified || user.email !== ADMIN_EMAIL) {
          return fail(res, 403, 'Acesso administrativo negado. Entre com a conta autorizada e verifique o e-mail.');
        }
        const config = body.config;
        if (!config || typeof config !== 'object' || Array.isArray(config)) return fail(res, 400, 'Configuração inválida.');
        if (JSON.stringify(config).length > 900_000) return fail(res, 413, 'Configuração grande demais.');
        await valueSet('sa:world_config', JSON.stringify(config));
        return res.json({ ok: true, backend: storageBackend() });
      }

      default:
        return fail(res, 400, 'Ação desconhecida.');
    }
  } catch (error) {
    console.error('Vercel DB error:', error);
    return fail(res, 500, 'O banco da Vercel falhou agora. Tente novamente.');
  }
}
