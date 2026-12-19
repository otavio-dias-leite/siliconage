/**
 * Fase 5 Federada — ponto de encontro (rendezvous) na Vercel.
 * SÓ apresenta peers: heartbeat leve + caixa de sinalização WebRTC.
 * Não processa o jogo. Google fica só com login; o banco é /api/db na Vercel.
 *
 * Armazenamento: memória da instância (efêmero). Se KV_REST_API_URL +
 * KV_REST_API_TOKEN existirem (Upstash/Vercel KV), usa REST compartilhado.
 * Sem isso, instâncias diferentes podem não se ver — limitação documentada
 * em docs/FEDERATION.md. Nós federados podem rodar este mesmo endpoint.
 */
const TTL_MS = 15_000;
const peers = new Map(); // peerId -> PeerInfo
const signals = []; // RendezvousSignal[]

function prune(now) {
  for (const [id, p] of peers) if (now - p.lastSeenMs > TTL_MS) peers.delete(id);
  while (signals.length && now - signals[0].createdAtMs > TTL_MS) signals.shift();
}

async function kv(command) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!res.ok) return null;
  return res.json();
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const now = Date.now();
  prune(now);
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const room = String(body.room || req.query?.room || '').slice(0, 64);
  if (!room) return res.status(400).json({ error: 'room obrigatória' });

  if (req.method === 'GET') {
    return res.json({ proto: 'siliconage-fed/1', room, peers: [...peers.values()].filter((p) => p.room === room) });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'método não suportado' });

  if (body.action === 'heartbeat' && body.peer?.peerId) {
    const peer = { ...body.peer, room, lastSeenMs: now };
    peers.set(peer.peerId, peer);
    await kv(['SET', `fed:peer:${peer.peerId}`, JSON.stringify(peer), 'PX', String(TTL_MS)]);
    const mine = [];
    for (let i = signals.length - 1; i >= 0; i--) {
      if (signals[i].to === peer.peerId) mine.unshift(...signals.splice(i, 1));
    }
    return res.json({
      proto: 'siliconage-fed/1', room,
      peers: [...peers.values()].filter((p) => p.room === room),
      signals: mine,
    });
  }
  if (body.action === 'signal' && body.signal?.to) {
    signals.push({ ...body.signal, room, createdAtMs: now });
    return res.json({ ok: true, peers: [...peers.values()].filter((p) => p.room === room), signals: [] });
  }
  return res.status(400).json({ error: 'action inválida' });
}
