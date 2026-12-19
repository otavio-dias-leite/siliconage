import { useEffect, useRef } from 'react';
import { HELD_ITEMS } from '../game/ItemCatalog';
import {
  getCachedLayeredAtlas,
  loadSharedLayeredAtlas,
} from '../game/LayeredChibiActor';
import type { HeldItemId } from '../game/types';

interface FirstPersonWeaponOverlayProps {
  visible: boolean;
  weaponId: HeldItemId;
  isMoving: boolean;
  attackProgress: number;
}

/**
 * Renders ALL 6 runtime-sliced First-Person held right-hand items (`Espada Gótica`,
 * `Lâmina Silícica`, `Martelo de Forja`, `Cajado de Silício`, `Caneca de Hidromel`,
 * `Poção de Vida`) when the player zooms into 1ª Pessoa!
 */
export function FirstPersonWeaponOverlay({
  visible,
  weaponId,
  isMoving,
  attackProgress,
}: FirstPersonWeaponOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ weaponId, isMoving, attackProgress });
  stateRef.current = { weaponId, isMoving, attackProgress };

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let frameId = 0;

    void loadSharedLayeredAtlas();

    const draw = (now: number) => {
      if (!alive) return;
      const canvas = canvasRef.current;
      const atlas = getCachedLayeredAtlas();
      if (canvas && atlas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const W = canvas.width;
          const H = canvas.height;
          ctx.clearRect(0, 0, W, H);

          const { weaponId: wId, isMoving: moving, attackProgress: atk } = stateRef.current;
          if (wId !== 'none') {
            const img = atlas.items1P[wId];
            if (img) {
              const spec = HELD_ITEMS[wId];
              const isConsumable = spec.category === 'consumable';
              const t = now * 0.001;
              const swayX = Math.sin(t * (moving ? 8.2 : 2.1)) * (moving ? 18 : 5);
              const swayY = Math.abs(Math.cos(t * (moving ? 8.2 : 2.1))) * (moving ? 14 : 4);

              let swingX = 0;
              let swingY = 0;
              let swingRot = 0;
              if (atk >= 0) {
                if (isConsumable) {
                  // Drinking / raising toast motion toward center!
                  const raise = Math.sin(atk * Math.PI);
                  swingX = -120 * raise;
                  swingY = -95 * raise;
                  swingRot = -0.58 * raise;
                } else if (atk < 0.22) {
                  const u = atk / 0.22;
                  swingX = 36 * u;
                  swingY = -28 * u;
                  swingRot = 0.28 * u;
                } else if (atk < 0.62) {
                  const u = (atk - 0.22) / 0.4;
                  swingX = 36 - 250 * u;
                  swingY = -28 + 82 * Math.sin(u * Math.PI);
                  swingRot = 0.28 - 1.38 * u;
                } else {
                  const u = (atk - 0.62) / 0.38;
                  swingX = -214 * (1 - u);
                  swingY = 0;
                  swingRot = -1.1 * (1 - u);
                }
              }

              ctx.save();
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.translate(W * 0.72 + swayX + swingX, H * 0.96 + swayY + swingY);
              ctx.rotate(swingRot);
              const drawSize = isConsumable ? 310 : 440;
              ctx.drawImage(img, -drawSize * 0.52, -drawSize * 0.9, drawSize, drawSize);
              ctx.restore();
            }
          }
        }
      }
      frameId = requestAnimationFrame(draw);
    };

    frameId = requestAnimationFrame(draw);
    return () => {
      alive = false;
      cancelAnimationFrame(frameId);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden"
      data-testid="first-person-overlay"
    >
      {/* Mira: anel + ponto, legível em qualquer bioma */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" aria-hidden="true">
        <div className="h-5 w-5 -translate-x-1/2 -translate-y-1/2 absolute left-1/2 top-1/2 rounded-full border-2 border-white/70 shadow-[0_0_0_1px_rgba(16,14,20,0.8)]" />
        <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 border border-stone-950" />
      </div>
      {weaponId !== 'none' && (
        <div className="ink-panel absolute bottom-[3vmin] left-1/2 -translate-x-1/2 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-100">
          Na mão: <span style={{ color: HELD_ITEMS[weaponId].accentHex }}>{HELD_ITEMS[weaponId].name}</span>
        </div>
      )}
      <canvas
        ref={canvasRef}
        width={680}
        height={520}
        className="absolute right-0 bottom-0 w-[min(72vw,560px)] h-auto drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]"
      />
    </div>
  );
}
