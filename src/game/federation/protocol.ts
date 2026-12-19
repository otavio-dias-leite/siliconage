/**
 * Fase 5 Federada — protocolo de mensagens P2P (WebRTC DataChannel).
 * Processamento no navegador dos jogadores; Vercel só apresenta peers;
 * Firebase só login/save/fallback. Ver docs/FEDERATION.md.
 */
export const FEDERATION_PROTOCOL = 'siliconage-fed/1';

export type FedMessageKind =
  | 'presence' | 'move' | 'chat' | 'world' | 'combat' | 'drop' | 'host' | 'ping';

export interface FedMessage {
  proto: typeof FEDERATION_PROTOCOL;
  kind: FedMessageKind;
  room: string;
  fromPeerId: string;
  characterId: string;
  characterName: string;
  sentAtMs: number;
  payload: Record<string, unknown>;
}

/** Sala por região (e interior, quando houver): meadow, magma, tavern... */
export function roomForRegion(region: string, location = 'overworld'): string {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'meadow';
  return location === 'overworld' ? `region:${clean(region)}` : `interior:${clean(location)}`;
}

export function makeMessage(
  kind: FedMessageKind, room: string, fromPeerId: string,
  characterId: string, characterName: string, payload: Record<string, unknown>,
): FedMessage {
  return {
    proto: FEDERATION_PROTOCOL, kind, room, fromPeerId,
    characterId, characterName, sentAtMs: Date.now(), payload,
  };
}

const KINDS = new Set<string>(['presence', 'move', 'chat', 'world', 'combat', 'drop', 'host', 'ping']);
export function decodeMessage(raw: string): FedMessage | null {
  try {
    const m = JSON.parse(raw) as FedMessage;
    if (m.proto !== FEDERATION_PROTOCOL || !KINDS.has(m.kind)) return null;
    if (!m.room || !m.fromPeerId || !m.characterId) return null;
    if (typeof m.payload !== 'object' || m.payload === null) return null;
    // Anti-spam básico: chat limitado, mensagens velhas descartadas.
    if (Date.now() - m.sentAtMs > 60_000) return null;
    if (m.kind === 'chat' && String(m.payload.text ?? '').length > 240) return null;
    return m;
  } catch { return null; }
}
export const encodeMessage = (m: FedMessage) => JSON.stringify(m);

/**
 * Impressão de identidade ao viajar entre nós: SHA-256 de
 * characterId + nó de origem. NÃO é assinatura criptográfica com segredo
 * (protótipo); a validação forte continua sendo login Firebase + lease.
 */
export async function identityFingerprint(characterId: string, homeNode: string): Promise<string> {
  const data = new TextEncoder().encode(`${FEDERATION_PROTOCOL}:${homeNode}:${characterId}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
