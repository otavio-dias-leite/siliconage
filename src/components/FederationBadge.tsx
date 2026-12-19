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
  const [status, setStatus] = useState('federado: local');
  const meshRef = useRef<PeerMesh | null>(null);
  const posRef = useRef({ x, z });
  posRef.current = { x, z };

  useEffect(() => {
    if (!characterId) return;
    const mesh = new PeerMesh(roomForRegion(region), characterId, characterName);
    meshRef.current = mesh;
    mesh.onPeersChanged = (peers, hostId) => {
      setStatus(peers.length <= 1
        ? 'federado: local (sem peers)'
        : `federado P2P: ${peers.length} peers · host ${hostId === mesh.peerId ? 'você' : 'peer'}`);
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
    <div className="ink-panel fixed right-[2vmin] top-[9vmin] z-30 rounded px-2.5 py-1.5 text-[11px] font-bold text-red-200"
      title="Multiplayer federado: processamento no navegador, Vercel apresenta peers e guarda o banco, Google só login">
      {status}
    </div>
  );
}
