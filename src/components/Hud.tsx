import { useEffect, useRef } from 'react';
import { Camera, Pause, Play, RotateCcw, Volume2, VolumeX, Swords, Wind, ArrowUp } from 'lucide-react';
import { CHIBI_TILESET_URL } from '../game/ChibiSpriteRenderer';
import { loadImageElement, sliceCutoutSpriteCell } from '../game/TilesetSlicer';
import type { CameraPreset, HudState, SpriteDirection } from '../game/types';

interface HudProps {
  hud: HudState;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onResetPosition: () => void;
  onReturnToTitle: () => void;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onRotateCamera: (deltaYaw: number) => void;
  onTouchMove: (x: number, z: number, sprint: boolean) => void;
  onTouchJump: (pressed: boolean) => void;
  onTouchDash: () => void;
  onTouchAttack: () => void;
}

const DIR_LABELS: Record<SpriteDirection, string> = {
  S: 'Frente',
  SE: 'Frente-Dir',
  E: 'Direita',
  NE: 'Costas-Dir',
  N: 'Costas',
  NW: 'Costas-Esq',
  W: 'Esquerda',
  SW: 'Frente-Esq',
};

const ANIM_LABELS: Record<HudState['animState'], string> = {
  idle: 'Parado',
  walk: 'Andando',
  run: 'Correndo',
  jump: 'Pulando',
  fall: 'Caindo',
  land: 'Pouso',
  dash: 'Esquiva',
  attack: 'Golpe',
};

/**
 * Real-time sliced Chibi Portrait cropped directly from Cell (0,0) of the illustrated tileset!
 */
function ChibiPortraitBadge() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadImageElement(CHIBI_TILESET_URL)
      .then((img) => {
        if (cancelled || !canvasRef.current) return;
        const cell = sliceCutoutSpriteCell(img, 4, 4, 0, 0, 192, {
          insetPx: 4,
          whiteThreshold: 234,
          maxChroma: 30,
          baselineRatio: 0.95,
          fillHeightRatio: 0.88,
        });
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, 96, 96);
        ctx.fillStyle = '#2c3342';
        ctx.fillRect(0, 0, 96, 96);
        // Crop tightly around the chibi's expressive head, crimson eyes & scarf
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(cell, 38, 12, 116, 106, 0, 0, 96, 96);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={96}
      className="w-full h-full block bg-[#2c3342]"
      aria-hidden="true"
    />
  );
}

export function Hud({
  hud,
  onToggleMute,
  onTogglePause,
  onResetPosition,
  onReturnToTitle,
  onSetCameraPreset,
  onRotateCamera,
  onTouchMove,
  onTouchJump,
  onTouchDash,
  onTouchAttack,
}: HudProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const handlePadStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    updateStick(e.clientX, e.clientY);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    updateStick(e.clientX, e.clientY);
  };

  const handlePadEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
    onTouchMove(0, 0, false);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    const nx = dx / maxR;
    const nz = -dy / maxR; // screen up -> forward (+moveZ)
    onTouchMove(nx, nz, dist > maxR * 0.85);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* TOP-LEFT: Compact Illustrated Chibi Plaque */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 ink-panel p-2 flex items-center gap-2.5 text-[#f7f5f0]">
        <div className="w-11 h-11 sm:w-12 sm:h-12 border-2 border-[#100e14] overflow-hidden shrink-0">
          <ChibiPortraitBadge />
        </div>
        <div className="flex flex-col pr-1.5 min-w-[116px]">
          <span className="text-xs sm:text-sm font-extrabold tracking-wide leading-tight">
            {hud.zoneName}
          </span>
          <span className="text-[10px] sm:text-[11px] text-[#c7c3d1] font-medium mt-0.5">
            {ANIM_LABELS[hud.animState]} · {DIR_LABELS[hud.direction]}
          </span>
          <div className="mt-1.5 flex items-center gap-1.5">
            <span className="text-[9px] uppercase tracking-wider text-[#9ea3b4]">Esquiva</span>
            <div className="h-1.5 flex-1 bg-[#14121a] border border-[#3a3647] overflow-hidden">
              <div
                className="h-full bg-[#e63946] transition-[width] duration-100"
                style={{ width: `${hud.dashReadyPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* TOP-RIGHT: Compact Utility Controls + Camera Presets */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Girar câmera esquerda"
            title="Girar Câmera"
            onClick={(e) => {
              e.currentTarget.blur();
              onRotateCamera(-Math.PI * 0.25);
            }}
            className="ink-button h-9 px-2.5 flex items-center gap-1 text-[11px] font-bold text-[#f7f5f0] cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Girar</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
            title="Áudio [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="ink-button w-9 h-9 flex items-center justify-center text-[#f7f5f0] cursor-pointer"
          >
            {hud.muted ? (
              <VolumeX className="w-4 h-4 text-[#f87171]" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pausar jogo"
            title="Pausa [Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="ink-button w-9 h-9 flex items-center justify-center text-[#f7f5f0] cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Zoom Distance Presets */}
        <div className="flex items-center gap-1 pointer-events-auto">
          {(
            [
              { id: 'close', label: 'Perto' },
              { id: 'standard', label: 'Padrão' },
              { id: 'overview', label: 'Alto' },
            ] as const
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSetCameraPreset(preset.id);
              }}
              className={`ink-button px-2.5 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                hud.cameraPreset === preset.id
                  ? 'border-[#e63946] text-[#fffdf8]'
                  : 'text-[#c7c3d1]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* BOTTOM-CENTER: Clean Desktop Control Hint (hidden on touch/mobile where touch controls appear) */}
      <div className="hidden md:flex absolute bottom-3 left-1/2 -translate-x-1/2 items-center gap-3 text-[11px] font-bold text-[#fffdf8] ink-outline-text whitespace-nowrap">
        <span>WASD Mover · Shift Correr · Espaço Pular · E Esquiva · Clique/J Golpe · C Câmera</span>
      </div>

      {/* MOBILE / TOUCH CONTROLS (< md) */}
      <div className="md:hidden fixed inset-x-0 bottom-4 px-4 flex items-end justify-between pointer-events-none">
        {/* Virtual Analog Joystick */}
        <div
          ref={padRef}
          onPointerDown={handlePadStart}
          onPointerMove={handlePadMove}
          onPointerUp={handlePadEnd}
          onPointerCancel={handlePadEnd}
          className="pointer-events-auto w-28 h-28 rounded-full bg-[#17151c]/60 border-2 border-[#100e14] flex items-center justify-center touch-none"
          aria-label="Controle direcional"
        >
          <div
            ref={knobRef}
            className="w-11 h-11 rounded-full bg-[#c42333] border-2 border-[#100e14] shadow-md"
          />
        </div>

        {/* Action Buttons Cluster */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          <button
            type="button"
            aria-label="Esquivar"
            onPointerDown={(e) => {
              e.preventDefault();
              onTouchDash();
            }}
            className="ink-button w-12 h-12 rounded-full flex items-center justify-center text-[#fffdf8]"
          >
            <Wind className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Pular"
            onPointerDown={(e) => {
              e.preventDefault();
              onTouchJump(true);
            }}
            onPointerUp={() => onTouchJump(false)}
            onPointerCancel={() => onTouchJump(false)}
            className="ink-button w-12 h-12 rounded-full flex items-center justify-center text-[#fffdf8]"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Atacar"
            onPointerDown={(e) => {
              e.preventDefault();
              onTouchAttack();
            }}
            className="ink-cta w-15 h-15 rounded-full flex items-center justify-center text-[#fffdf8]"
          >
            <Swords className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 bg-[#100e14]/65 flex items-center justify-center p-4 pointer-events-auto">
          <div className="ink-panel w-full max-w-xs p-6 flex flex-col gap-4 text-[#f7f5f0]">
            <div>
              <h2 className="text-lg font-extrabold tracking-wide">Pausado</h2>
              <p className="text-xs text-[#b8b4c4] mt-1">
                {hud.zoneName} · Posição ({hud.playerX}, {hud.playerZ})
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="ink-cta w-full py-2.5 text-xs font-extrabold uppercase tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Continuar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetPosition();
                  onTogglePause();
                }}
                className="ink-button w-full py-2.5 text-xs font-bold text-[#f7f5f0] flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Voltar ao Centro</span>
              </button>

              <button
                type="button"
                onClick={onReturnToTitle}
                className="ink-button w-full py-2.5 text-xs font-bold text-[#c7c3d1] cursor-pointer"
              >
                Tela Inicial
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
