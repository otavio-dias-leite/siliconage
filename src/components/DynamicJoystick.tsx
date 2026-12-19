import { useRef, useState } from 'react';

/**
 * Fase 3: joystick dinâmico — nasce onde o dedo toca na metade esquerda,
 * o botão segue o dedo e some ao soltar. Tamanho em % da tela (vmin).
 */
export function DynamicJoystick({ onMove }: { onMove: (x: number, z: number, sprint: boolean) => void }) {
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const RADIUS_VMIN = 9;

  const radiusPx = () => (Math.min(window.innerWidth, window.innerHeight) * RADIUS_VMIN) / 100;

  return (
    <div
      className="pointer-events-auto fixed left-0 bottom-0 z-20 h-[55%] w-[45%] touch-none"
      aria-label="Joystick de movimento"
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        e.currentTarget.setPointerCapture(e.pointerId);
        origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        setKnob({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
      }}
      onPointerMove={(e) => {
        const o = origin.current;
        if (!o || o.id !== e.pointerId) return;
        const r = radiusPx();
        let dx = (e.clientX - o.x) / r;
        let dy = -(e.clientY - o.y) / r;
        const len = Math.hypot(dx, dy);
        const cl = Math.min(1, len);
        if (len > 0.05) { dx = (dx / len) * cl; dy = (dy / len) * cl; } else { dx = 0; dy = 0; }
        setKnob({ x: o.x, y: o.y, dx: dx * r, dy: -dy * r });
        onMove(dx, dy, cl > 0.82);
      }}
      onPointerUp={() => { origin.current = null; setKnob(null); onMove(0, 0, false); }}
      onPointerCancel={() => { origin.current = null; setKnob(null); onMove(0, 0, false); }}
    >
      {knob ? (
        <>
          <div
            className="fixed rounded-full border-2 border-red-500/80 bg-black/45 shadow-[inset_0_0_24px_rgba(214,40,57,0.35)]"
            style={{
              width: `${RADIUS_VMIN * 2}vmin`, height: `${RADIUS_VMIN * 2}vmin`,
              left: knob.x, top: knob.y, transform: 'translate(-50%,-50%)',
            }}
          />
          <div
            className="fixed rounded-full border-2 border-black bg-gradient-to-b from-red-500 to-red-800 shadow-[inset_0_2px_0_rgba(255,195,195,0.45),0_4px_0_rgba(16,14,20,0.55)]"
            style={{
              width: '8vmin', height: '8vmin',
              left: knob.x + knob.dx, top: knob.y + knob.dy, transform: 'translate(-50%,-50%)',
            }}
          />
        </>
      ) : (
        <div className="absolute bottom-[6vmin] left-[6vmin] flex items-center justify-center rounded-full border-2 border-red-500/50 bg-black/40 text-[2.2vmin] font-extrabold uppercase text-red-200"
          style={{ width: '18vmin', height: '18vmin' }}>
          Mover
        </div>
      )}
    </div>
  );
}
