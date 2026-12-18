import { useEffect, useRef } from 'react';
import {
  Camera,
  Compass,
  Map as MapIcon,
  MousePointer,
  Pause,
  Shield,
  Sparkles,
  Sword,
  Users,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import {
  compositeLayeredChibi,
  loadSharedLayeredAtlas,
} from '../game/LayeredChibiActor';
import type {
  ArmorId,
  CameraMode,
  CharacterAppearance,
  HudState,
  WeaponId,
} from '../game/types';

interface HudProps {
  hud: HudState;
  appearance: CharacterAppearance;
  onSetCameraMode: (mode: CameraMode) => void;
  onSetEquipment: (armorId: ArmorId, weaponId: WeaponId) => void;
  onOpenWorldMap: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRequestMouseLock: () => void;
  onTouchMove: (x: number, z: number, sprint: boolean) => void;
  onTouchJump: (pressed: boolean) => void;
  onTouchDash: () => void;
  onTouchAttack: () => void;
}

function PortraitBadge({ appearance }: { appearance: CharacterAppearance }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let alive = true;
    loadSharedLayeredAtlas()
      .then((atlas) => {
        if (!alive || !ref.current) return;
        const ctx = ref.current.getContext('2d');
        if (!ctx) return;
        compositeLayeredChibi(ctx, atlas, {
          direction: 'S',
          animState: 'idle',
          gaitPhase: 0,
          animTime: 0,
          attackCombo: 0,
          attackProgress: -1,
          scaleX: 1,
          scaleY: 1,
          appearance,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [appearance]);

  return (
    <canvas
      ref={ref}
      width={512}
      height={512}
      className="w-12 h-12 rounded bg-stone-950 border border-stone-700 shrink-0"
    />
  );
}

export function Hud({
  hud,
  appearance,
  onSetCameraMode,
  onSetEquipment,
  onOpenWorldMap,
  onTogglePause,
  onToggleMute,
  onRequestMouseLock,
  onTouchMove,
  onTouchJump,
  onTouchDash,
  onTouchAttack,
}: HudProps) {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);

  const xpPct = Math.min(100, Math.round((hud.xp / Math.max(1, hud.xpToNext)) * 100));

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-4"
      data-testid="game-hud"
    >
      {/* Top Row: Character Status Plaque + Vehicle Disembark Alert + Top-Right Controls */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left Character Plaque */}
        <div className="ink-panel pointer-events-auto rounded-lg p-2.5 flex items-center gap-2.5 text-stone-100 max-w-[295px]">
          <PortraitBadge appearance={appearance} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-extrabold text-white truncate">
                {hud.characterName}
              </span>
              <span className="text-[11px] font-bold text-amber-300 font-tabular shrink-0">
                Nv.{hud.level}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded bg-stone-800 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between gap-3 text-[10px] text-stone-300 font-tabular">
              <span className="truncate">{hud.regionName}</span>
              <span className="text-emerald-300 font-bold shrink-0">
                Slimes: {hud.slimesDefeated}
              </span>
            </div>
          </div>
        </div>

        {/* Center Contextual Banner (Arrival Vehicle Disembark OR Infinite Ocean) */}
        <div className="hidden md:flex flex-col items-center gap-1.5">
          {hud.inVehicle && (
            <div
              data-testid="vehicle-banner"
              className="ink-panel px-4 py-2 rounded-lg text-xs font-bold text-amber-200 flex items-center gap-2"
            >
              <Compass className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                A bordo de <strong className="text-white">{hud.vehicleLabel}</strong> — caminhe pela rampa à frente para desembarcar!
              </span>
            </div>
          )}
          {hud.inInfiniteSea && (
            <div
              data-testid="infinite-sea-banner"
              className="ink-panel px-4 py-1.5 rounded-lg text-xs font-bold text-cyan-200 flex items-center gap-2"
            >
              <Waves className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Mar Infinito · Sem barreiras</span>
            </div>
          )}
        </div>

        {/* Top-Right Compact Action Bar */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div
            className="ink-panel px-2.5 py-2 rounded text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 font-tabular"
            title="Jogadores no mesmo mundo"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{hud.onlinePlayersCount}</span>
            <span className="hidden sm:inline text-stone-300">
              {hud.isOnlineMode ? 'Online' : 'Local'}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenWorldMap}
            aria-label="Abrir Mapa do Mundo"
            className="ink-button cursor-pointer flex items-center gap-1.5 px-2.5 py-2 rounded text-xs font-bold text-amber-200"
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mapa (M)</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
            className="ink-button cursor-pointer p-2 rounded text-stone-200"
          >
            {hud.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            aria-label="Pausar jogo"
            className="ink-button cursor-pointer p-2 rounded text-stone-200"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Row: Equipment Layer Switcher + Camera Mode / Pointer Lock Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-2">
        {/* Bottom-Left: Independent Layer Equipment Bar (Armor + Weapon) */}
        <div className="pointer-events-auto ink-panel rounded-lg p-2 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-100">
          <button
            type="button"
            onClick={() =>
              onSetEquipment(
                hud.armorId === 'none' ? 'gothic_plate' : 'none',
                hud.weaponId,
              )
            }
            className={`cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded font-bold border transition-colors ${
              hud.armorId === 'gothic_plate'
                ? 'bg-red-700 border-red-400 text-white'
                : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            {hud.armorId === 'gothic_plate' ? 'Armadura Gótica' : 'Sem Armadura'}
          </button>

          <button
            type="button"
            onClick={() =>
              onSetEquipment(
                hud.armorId,
                hud.weaponId === 'none'
                  ? 'gothic_sword'
                  : hud.weaponId === 'gothic_sword'
                    ? 'silicon_blade'
                    : 'none',
              )
            }
            className={`cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded font-bold border transition-colors ${
              hud.weaponId === 'silicon_blade'
                ? 'bg-cyan-800 border-cyan-400 text-white'
                : hud.weaponId === 'gothic_sword'
                  ? 'bg-amber-800 border-amber-400 text-white'
                  : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
            }`}
          >
            {hud.weaponId === 'silicon_blade' ? (
              <Sparkles className="w-3.5 h-3.5" />
            ) : (
              <Sword className="w-3.5 h-3.5" />
            )}
            {hud.weaponId === 'none'
              ? 'Mãos Vazias'
              : hud.weaponId === 'gothic_sword'
                ? 'Espada Gótica'
                : 'Lâmina Silícica'}
          </button>
        </div>

        {/* Bottom-Right: Camera Zoom Modes (1ª / 3ª / Tática) + Mouse Game Mode (Pointer Lock) */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={onRequestMouseLock}
            className={`ink-button cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-bold ${
              hud.pointerLocked ? 'text-emerald-300 border-emerald-500' : 'text-stone-200'
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" />
            {hud.pointerLocked ? 'Modo Mouse Ativo (ESC solta)' : 'Modo Mouse Livre'}
          </button>

          <div
            className="ink-panel rounded-lg p-1 flex items-center gap-1"
            role="group"
            aria-label="Modo de câmera"
          >
            <Camera className="w-3.5 h-3.5 text-stone-400 mx-1 hidden sm:block" />
            {(
              [
                { id: 'first', label: '1ª Pessoa' },
                { id: 'third', label: '3ª Pessoa' },
                { id: 'tactical', label: 'Tática' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSetCameraMode(cam.id)}
                className={`cursor-pointer px-2.5 py-1 rounded text-[11px] font-bold transition-colors ${
                  hud.cameraMode === cam.id
                    ? 'bg-red-700 text-white'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mobile Touch Controls (shown only on coarse pointers / narrow viewports) */}
      <div className="sm:hidden fixed inset-x-3 bottom-16 flex items-end justify-between pointer-events-none">
        <div
          ref={joyRef}
          className="pointer-events-auto w-24 h-24 rounded-full bg-stone-950/60 border-2 border-stone-500/70 flex items-center justify-center touch-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            joyOrigin.current = {
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            };
          }}
          onPointerMove={(e) => {
            if (!joyOrigin.current) return;
            const dx = (e.clientX - joyOrigin.current.x) / 38;
            const dy = -(e.clientY - joyOrigin.current.y) / 38;
            const len = Math.hypot(dx, dy);
            const cl = Math.min(1, len);
            const nx = len > 0.05 ? (dx / len) * cl : 0;
            const nz = len > 0.05 ? (dy / len) * cl : 0;
            onTouchMove(nx, nz, cl > 0.82);
          }}
          onPointerUp={() => {
            joyOrigin.current = null;
            onTouchMove(0, 0, false);
          }}
          onPointerCancel={() => {
            joyOrigin.current = null;
            onTouchMove(0, 0, false);
          }}
        >
          <div className="w-9 h-9 rounded-full bg-white/80 border-2 border-stone-900" />
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchDash()}
            className="ink-button px-3 py-3 rounded-full text-xs font-extrabold text-amber-200"
          >
            DASH
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchJump(true)}
            onPointerUp={() => onTouchJump(false)}
            className="ink-button px-3 py-3 rounded-full text-xs font-extrabold text-white"
          >
            PULO
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchAttack()}
            className="ink-cta px-3.5 py-3.5 rounded-full text-xs font-extrabold text-white"
          >
            ATACAR
          </button>
        </div>
      </div>
    </div>
  );
}
