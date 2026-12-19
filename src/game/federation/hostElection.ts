/**
 * Eleição de host federada: determinística (menor peerId vivo vence),
 * com migração automática quando o host sai/expira. O host valida
 * combate/drops da sala dentro do possível (anti-cheat leve, protótipo).
 */
export interface PeerInfo {
  peerId: string;
  characterId: string;
  characterName: string;
  room: string;
  lastSeenMs: number;
  joinedAtMs: number;
}

export const PEER_TTL_MS = 15_000;

export function alivePeers(peers: PeerInfo[], room: string, nowMs = Date.now()): PeerInfo[] {
  return peers
    .filter((p) => p.room === room && nowMs - p.lastSeenMs <= PEER_TTL_MS)
    .sort((a, b) => a.peerId.localeCompare(b.peerId));
}

/** Host = menor peerId vivo da sala; null se sala vazia (joga local). */
export function electHost(peers: PeerInfo[], room: string, nowMs = Date.now()): string | null {
  return alivePeers(peers, room, nowMs)[0]?.peerId ?? null;
}

export function hostChanged(prevHost: string | null, peers: PeerInfo[], room: string, nowMs = Date.now()): boolean {
  return electHost(peers, room, nowMs) !== prevHost;
}

/** Anti-duplicado federado: mesmo personagem, dois peers -> o mais antigo fica. */
export function duplicateCharacterPeers(peers: PeerInfo[], room: string, nowMs = Date.now()): PeerInfo[] {
  const seen = new Map<string, PeerInfo>();
  const dupes: PeerInfo[] = [];
  for (const p of alivePeers(peers, room, nowMs).sort((a, b) => a.joinedAtMs - b.joinedAtMs)) {
    if (seen.has(p.characterId)) dupes.push(p);
    else seen.set(p.characterId, p);
  }
  return dupes;
}

/** Validação do host para combate/drop (limites plausíveis). */
export function hostValidate(
  kind: 'combat' | 'drop', payload: Record<string, unknown>,
): { ok: boolean; reason?: string } {
  if (kind === 'combat') {
    const damage = Number(payload.damage);
    if (!Number.isFinite(damage) || damage < 0 || damage > 500) return { ok: false, reason: 'dano implausível' };
  }
  if (kind === 'drop') {
    const qty = Number(payload.quantity ?? 1);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) return { ok: false, reason: 'quantidade implausível' };
    if (!payload.itemId) return { ok: false, reason: 'item ausente' };
  }
  return { ok: true };
}
