import { useRef, useState } from 'react';
import { Sword, Shield, Zap, ArrowUp } from 'lucide-react';
import type { HudSnapshot } from '../game/types';
import { AbilityIconSvg } from './GothicIcons';

interface MobileControlsProps {
  hud: HudSnapshot;
  onJoystickMove: (x: number, y: number) => void;
  onAction: (action: string) => void;
  onBlockChange: (blocking: boolean) => void;
  onCastAbility: (slot: number) => void;
  onUseItem: (slot: number) => void;
}

export function MobileControls({
  hud,
  onJoystickMove,
  onAction,
  onBlockChange,
  onCastAbility,
  onUseItem,
}: MobileControlsProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);

  const handleStickPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onJoystickMove(dx / maxR, dy / maxR);
  };

  return (
    <div className="md:hidden fixed inset-x-0 bottom-0 z-30 pointer-events-none px-3 pb-4 flex items-end justify-between">
      {/* Left Thumbstick + Quick Heal */}
      <div className="flex flex-col items-start gap-2 pointer-events-auto">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => onUseItem(0)}
            aria-label="Usar Frasco Carmesim"
            className="gothic-slot px-2.5 py-1 text-[11px] font-tabular text-[#fca5a5]"
          >
            HP ({hud.inventory.crimson_flask || 0})
          </button>
          <button
            type="button"
            onClick={() => onUseItem(1)}
            aria-label="Usar Éter Silícico"
            className="gothic-slot px-2.5 py-1 text-[11px] font-tabular text-[#7dd3fc]"
          >
            MP ({hud.inventory.ether_vial || 0})
          </button>
        </div>

        <div
          ref={stickRef}
          onPointerDown={(e) => {
            activePointer.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            handleStickPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointer.current === e.pointerId) {
              handleStickPointer(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            if (activePointer.current === e.pointerId) {
              activePointer.current = null;
              setKnob({ x: 0, y: 0 });
              onJoystickMove(0, 0);
            }
          }}
          onPointerCancel={() => {
            activePointer.current = null;
            setKnob({ x: 0, y: 0 });
            onJoystickMove(0, 0);
          }}
          className="w-28 h-28 rounded-full bg-[#130d1d]/75 border-2 border-[#4c3d5e] relative flex items-center justify-center touch-none"
          aria-label="Controle direcional virtual"
        >
          <div
            className="w-11 h-11 rounded-full bg-[#991b2b]/90 border-2 border-[#f87171]"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>
      </div>

      {/* Right Combat + Silicon Magic Cluster */}
      <div className="flex flex-col items-end gap-2 pointer-events-auto">
        <div className="flex gap-1.5">
          {hud.activeAbilities.slice(0, 4).map((abId, idx) => (
            <button
              key={abId}
              type="button"
              onClick={() => onCastAbility(idx)}
              aria-label={`Magia ${abId}`}
              className="gothic-slot w-11 h-11 p-1.5 active:scale-95"
            >
              <AbilityIconSvg id={abId} />
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 items-center">
          <button
            type="button"
            onPointerDown={() => onBlockChange(true)}
            onPointerUp={() => onBlockChange(false)}
            onPointerLeave={() => onBlockChange(false)}
            aria-label="Bloquear e aparar"
            className="gothic-slot w-12 h-12 rounded-full flex items-center justify-center text-[#38bdf8] active:scale-95"
          >
            <Shield className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onAction('dodge')}
            aria-label="Esquivar"
            className="gothic-slot w-12 h-12 rounded-full flex items-center justify-center text-[#fbbf24] active:scale-95"
          >
            <Zap className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onAction('jump')}
            aria-label="Pular"
            className="gothic-slot w-12 h-12 rounded-full flex items-center justify-center text-[#e2d8f0] active:scale-95"
          >
            <ArrowUp className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onAction('heavy')}
            aria-label="Ataque pesado"
            className="gothic-slot col-span-1 w-12 h-12 rounded-full flex items-center justify-center text-[#f43f5e] text-xs font-gothic font-bold active:scale-95"
          >
            PES
          </button>
          <button
            type="button"
            onClick={() => onAction('attack')}
            aria-label="Ataque de espada"
            className="gothic-slot-active col-span-2 h-14 px-5 rounded-full flex items-center justify-center gap-1.5 bg-[#8f182a]/90 text-white font-gothic font-bold text-sm active:scale-95"
          >
            <Sword className="w-5 h-5" />
            Atacar
          </button>
        </div>
      </div>
    </div>
  );
}
