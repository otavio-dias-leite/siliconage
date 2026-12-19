import { decodeMessage, encodeMessage, makeMessage, type FedMessage, type FedMessageKind } from './protocol';
import { electHost, type PeerInfo } from './hostElection';

/**
 * Malha P2P por sala via WebRTC DataChannels.
 * Sinalização (oferta/resposta/ICE) passa pelo ponto de encontro
 * (/api/rendezvous na Vercel, ou nó federado compatível em VITE_RENDEZVOUS_URL).
 * Depois de conectado, movimento/presença/chat NÃO tocam o Firebase.
 */
export interface RendezvousSignal {
  id: string; room: string; from: string; to: string;
  type: 'offer' | 'answer' | 'ice';
  data: unknown; createdAtMs: number;
}

export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: import.meta.env.VITE_TURN_USERNAME as string | undefined,
      credential: import.meta.env.VITE_TURN_CREDENTIAL as string | undefined,
    });
  }
  return servers;
}

export class PeerMesh {
  readonly peerId = crypto.randomUUID();
  private pcs = new Map<string, RTCPeerConnection>();
  private channels = new Map<string, RTCDataChannel>();
  private peers: PeerInfo[] = [];
  private timer: number | null = null;
  private closed = false;
  onMessage: ((m: FedMessage) => void) | null = null;
  onPeersChanged: ((peers: PeerInfo[], hostId: string | null) => void) | null = null;

  constructor(
    private room: string,
    private characterId: string,
    private characterName: string,
    private rendezvousUrl: string =
      (import.meta.env.VITE_RENDEZVOUS_URL as string | undefined) || '/api/rendezvous',
  ) {}

  get hostId(): string | null { return electHost(this.peers, this.room); }
  get isHost(): boolean { return this.hostId === this.peerId || this.peers.length <= 1; }
  get peerCount(): number { return this.channels.size; }

  async start() {
    await this.poll();
    this.timer = window.setInterval(() => { void this.poll(); }, 4000);
  }

  close() {
    this.closed = true;
    if (this.timer) window.clearInterval(this.timer);
    for (const pc of this.pcs.values()) pc.close();
    this.pcs.clear(); this.channels.clear();
  }

  broadcast(kind: FedMessageKind, payload: Record<string, unknown>) {
    const raw = encodeMessage(makeMessage(kind, this.room, this.peerId, this.characterId, this.characterName, payload));
    for (const ch of this.channels.values()) {
      if (ch.readyState === 'open') ch.send(raw);
    }
  }

  private async api(body: Record<string, unknown>) {
    const res = await fetch(this.rendezvousUrl, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`rendezvous ${res.status}`);
    return res.json() as Promise<{ peers: PeerInfo[]; signals: RendezvousSignal[] }>;
  }

  private async poll() {
    if (this.closed) return;
    try {
      const { peers, signals } = await this.api({
        action: 'heartbeat', room: this.room,
        peer: {
          peerId: this.peerId, characterId: this.characterId,
          characterName: this.characterName, room: this.room,
          lastSeenMs: Date.now(), joinedAtMs: Date.now(),
        },
      });
      this.peers = peers;
      this.onPeersChanged?.(peers, this.hostId);
      for (const p of peers) {
        // Quem tem peerId menor inicia a conexão (evita oferta dupla).
        if (p.peerId > this.peerId && !this.pcs.has(p.peerId)) void this.connectTo(p.peerId);
      }
      for (const sig of signals) await this.handleSignal(sig);
    } catch {
      // Sem rendezvous: joga local/offline; Firebase segue como fallback.
      this.onPeersChanged?.([], this.peerId);
    }
  }

  private pcFor(remoteId: string): RTCPeerConnection {
    let pc = this.pcs.get(remoteId);
    if (pc) return pc;
    pc = new RTCPeerConnection({ iceServers: iceServers() });
    this.pcs.set(remoteId, pc);
    pc.onicecandidate = (e) => {
      if (e.candidate) void this.sendSignal(remoteId, 'ice', e.candidate.toJSON());
    };
    pc.ondatachannel = (e) => this.bindChannel(remoteId, e.channel);
    pc.onconnectionstatechange = () => {
      if (pc && ['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
        this.channels.delete(remoteId);
        this.pcs.delete(remoteId);
        pc.close();
      }
    };
    return pc;
  }

  private bindChannel(remoteId: string, ch: RTCDataChannel) {
    this.channels.set(remoteId, ch);
    ch.onmessage = (e) => {
      const m = decodeMessage(String(e.data));
      if (m && m.room === this.room) this.onMessage?.(m);
    };
    ch.onopen = () => this.broadcast('presence', { joined: true });
  }

  private async sendSignal(to: string, type: RendezvousSignal['type'], data: unknown) {
    try {
      await this.api({
        action: 'signal', room: this.room,
        signal: { id: crypto.randomUUID(), room: this.room, from: this.peerId, to, type, data, createdAtMs: Date.now() },
      });
    } catch { /* reconexão no próximo poll */ }
  }

  private async connectTo(remoteId: string) {
    const pc = this.pcFor(remoteId);
    const ch = pc.createDataChannel('siliconage-fed/1');
    this.bindChannel(remoteId, ch);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.sendSignal(remoteId, 'offer', offer);
  }

  private async handleSignal(sig: RendezvousSignal) {
    if (sig.to !== this.peerId) return;
    const pc = this.pcFor(sig.from);
    if (sig.type === 'offer') {
      await pc.setRemoteDescription(sig.data as RTCSessionDescriptionInit);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this.sendSignal(sig.from, 'answer', answer);
    } else if (sig.type === 'answer') {
      await pc.setRemoteDescription(sig.data as RTCSessionDescriptionInit);
    } else if (sig.type === 'ice') {
      try { await pc.addIceCandidate(sig.data as RTCIceCandidateInit); } catch { /* candidato tardio */ }
    }
  }
}
