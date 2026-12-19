import { useEffect, useRef, useState } from 'react';
import { PeerMesh } from '../game/federation/peerMesh';
import { roomForRegion } from '../game/federation/protocol';

/**
 * Fase 5: presença/movimento P2P federado. Quando há peers, o tráfego
 * vai navegador->navegador; Google é só login e a Vercel é o banco/ponto de encontro.
 */
export function FederationBadge({ region, characterId, characterName, x, z }: {
  region: string; characterId: string | null; characterName: string; x: number; z: number;
}) {
  const [status, setStatus] = useState('Federado: local');
  const [peerCount, setPeerCount] = useState(0);
  const meshRef = useRef<PeerMesh | null>(null);
  const posRef = useRef({ x, z });
  posRef.current = { x, z };

  useEffect(() => {
    if (!characterId) return;
    const mesh = new PeerMesh(roomForRegion(region), characterId, characterName);
    meshRef.current = mesh;
    mesh.onPeersChanged = (peers, hostId) => {
      setPeerCount(peers.length);
      setStatus(peers.length <= 1
        ? 'Federado: local (sem peers)'
        : `Federado P2P: ${peers.length} peers · host ${hostId === mesh.peerId ? 'você' : 'peer'}`);
    };
    mesh.onMessage = (m) => {
      window.dispatchEvent(new CustomEvent('siliconage:fed-message', { detail: m }));
    };
    void mesh.start();
    const beat = window.setInterval(() => {
      mesh.broadcast('move', { x: posRef.current.x, z: posRef.current.z });
    }, 2000);
    return () => { window.clearInterval(beat); mesh.close(); meshRef.current = null; };
  }, [region, characterId, characterName]);

  return (
    <div
      className="ink-panel fixed right-[2vmin] top-[9vmin] z-30 flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-extrabold text-red-100"
      role="status"
      title="Multiplayer federado: processamento no navegador, Vercel apresenta peers e guarda o banco, Google só login"
    >
      <span
        className={`h-2 w-2 rounded-full ${peerCount > 1 ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]' : 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]'}`}
        aria-hidden="true"
      />
      {status}
    </div>
  );
}
