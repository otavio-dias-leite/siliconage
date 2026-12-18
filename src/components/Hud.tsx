import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Coins,
  Compass,
  DoorOpen,
  Globe2,
  Heart,
  Map as MapIcon,
  MessageSquare,
  MousePointer,
  Pause,
  ScrollText,
  Shield,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { HELD_ITEMS } from '../game/ItemCatalog';
import {
  compositeLayeredChibi,
  loadSharedLayeredAtlas,
} from '../game/LayeredChibiActor';
import { BEACON_PALETTE } from '../game/WorldRegions';
import type {
  ArmorId,
  CameraMode,
  CharacterAppearance,
  HeldItemId,
  HudState,
} from '../game/types';

interface HudProps {
  hud: HudState;
  appearance: CharacterAppearance;
  onSetCameraMode: (mode: CameraMode) => void;
  onSetEquipment: (armorId: ArmorId, weaponId: HeldItemId) => void;
  onInteractNearby: () => void;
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
  onInteractNearby,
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
  const [rosterOpen, setRosterOpen] = useState(false);

  const hpPct = Math.min(100, Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100));
  const xpPct = Math.min(100, Math.round((hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const beaconPal = BEACON_PALETTE[hud.worldGlobal.beaconColor] ?? BEACON_PALETTE.cyan;

  return (
    <>
      {/* Smooth Black Doorway Teleport Fade Curtain */}
      {hud.transitionFade > 0.01 && (
        <div
          className="fixed inset-0 z-50 bg-[#0d0a12] pointer-events-none"
          style={{ opacity: hud.transitionFade }}
        />
      )}

      <div
        className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-4"
        data-testid="game-hud"
      >
        {/* Top Row: Character Plaque + Contextual World Banner + Online Roster & Controls */}
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left Character Plaque */}
          <div className="ink-panel pointer-events-auto rounded-lg p-2.5 flex items-center gap-2.5 text-stone-100 max-w-[310px]">
            <PortraitBadge appearance={appearance} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white truncate">
                  {hud.characterName}
                </span>
                <div className="flex items-center gap-2 text-[11px] font-bold font-tabular shrink-0">
                  <span className="text-amber-300 flex items-center gap-0.5">
                    <Coins className="w-3 h-3" />
                    {hud.gold}
                  </span>
                  <span className="text-emerald-300">Nv.{hud.level}</span>
                </div>
              </div>

              {/* HP Bar */}
              <div className="mt-1 flex items-center gap-1.5">
                <Heart className="w-3 h-3 text-rose-400 shrink-0" />
                <div className="h-1.5 flex-1 rounded bg-stone-800 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-all duration-200"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <span className="text-[10px] text-rose-200 font-tabular">{hud.hp}</span>
              </div>

              {/* XP Bar */}
              <div className="mt-1 h-1 w-full rounded bg-stone-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-stone-300 font-tabular">
                <span className="truncate">{hud.locationLabel}</span>
                <span className="text-emerald-300 font-bold shrink-0">
                  Slimes: {hud.slimesDefeated}
                </span>
              </div>
            </div>
          </div>

          {/* Center Contextual Banners: Vehicle Interior / Infinite Ocean / Quest / Live World Feed */}
          <div className="hidden md:flex flex-col items-center gap-1.5 max-w-md">
            {hud.inVehicle && (
              <div
                data-testid="vehicle-banner"
                className="ink-panel px-3.5 py-1.5 rounded-lg text-xs font-bold text-amber-200 flex items-center gap-2"
              >
                <Compass className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Dentro de <strong className="text-white">{hud.vehicleLabel}</strong> — vá até a porta ao sul e aperte [E] para desembarcar!
                </span>
              </div>
            )}

            {hud.inInfiniteSea && (
              <div
                data-testid="infinite-sea-banner"
                className="ink-panel px-3.5 py-1.5 rounded-lg text-xs font-bold text-cyan-200 flex items-center gap-2"
              >
                <Waves className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Mar Infinito · Sem barreiras</span>
              </div>
            )}

            {hud.quest.accepted && !hud.quest.completed && (
              <div className="ink-panel px-3 py-1 rounded text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 font-tabular">
                <ScrollText className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {hud.quest.title}: {hud.quest.progress}/{hud.quest.targetCount}
                  {hud.quest.progress >= hud.quest.targetCount ? ' · Volte a Bram!' : ''}
                </span>
              </div>
            )}

            {/* Shared Live World Action Ticker (latest action impacting the online world!) */}
            {(hud.worldFeed.length > 0 || hud.worldGlobal.lastActionText) && (
              <div
                data-testid="world-impact-banner"
                className="ink-panel px-3 py-1 rounded text-[11px] text-stone-200 flex items-center gap-2"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: beaconPal.hex }}
                />
                <span className="truncate max-w-[360px]">
                  {hud.worldFeed[0]?.message || hud.worldGlobal.lastActionText}
                </span>
              </div>
            )}
          </div>

          {/* Top-Right Compact Action Bar + Clickable Live Online Players Roster */}
          <div className="pointer-events-auto relative flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRosterOpen((v) => !v)}
              aria-expanded={rosterOpen}
              aria-label="Ver jogadores online e estado do mundo"
              className="ink-panel cursor-pointer px-2.5 py-2 rounded text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 font-tabular hover:border-emerald-400"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{hud.onlinePlayersCount}</span>
              <span className="hidden sm:inline text-stone-200">
                {hud.isOnlineMode ? 'Online' : 'Local'}
              </span>
            </button>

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

            {/* Dropdown: Shared Online World Roster & Collective World Impact */}
            {rosterOpen && (
              <div
                data-testid="online-roster-panel"
                className="ink-panel absolute right-0 top-11 w-72 rounded-xl p-3.5 text-stone-100 z-30 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-white">
                  <span className="flex items-center gap-1.5">
                    <Globe2 className="w-3.5 h-3.5 text-cyan-400" />
                    Mundo Compartilhado
                  </span>
                  <span className={hud.isOnlineMode ? 'text-emerald-400' : 'text-amber-300'}>
                    {hud.isOnlineMode ? 'Firebase Live' : 'Sessão Local'}
                  </span>
                </div>

                <div className="rounded bg-stone-950/90 border border-stone-800 p-2 text-[11px] space-y-1 font-tabular">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-400">Farol Silícico</span>
                    <span className="font-bold" style={{ color: beaconPal.hex }}>
                      {beaconPal.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-400">Slimes derrotados (Global)</span>
                    <span className="text-emerald-300 font-bold">
                      {hud.worldGlobal.totalSlimesSlain}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-400">Rodadas na Taverna</span>
                    <span className="text-amber-300 font-bold">
                      {hud.worldGlobal.tavernCheersCount}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                    Jogadores no Mundo ({hud.onlineRoster.length})
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {hud.onlineRoster.map((p) => (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-stone-900/90 border border-stone-800"
                      >
                        <span className="font-bold text-white truncate">
                          {p.name} {p.isSelf ? '(Você)' : ''}
                        </span>
                        <span className="text-[10px] text-stone-400 truncate max-w-[125px]">
                          {p.locationLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {hud.worldFeed.length > 0 && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                      Impactos Recentes
                    </div>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {hud.worldFeed.slice(0, 4).map((ev) => (
                        <div
                          key={ev.id}
                          className="text-[10px] text-stone-300 leading-snug border-l-2 pl-2"
                          style={{ borderColor: ev.accentHex }}
                        >
                          {ev.message}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Floating Toast Notification */}
        {hud.toastText && (
          <div className="self-center ink-panel px-4 py-2 rounded-lg text-xs font-extrabold text-amber-200 shadow-xl">
            {hud.toastText}
          </div>
        )}

        {/* Bottom Area: Contextual [E] Interaction Button + Equipment Hotbar + Camera Controls */}
        <div className="flex flex-col gap-2">
          {/* Interactive [E] Prompt for 2D Doorways, NPCs & Plaza Silicon Beacon */}
          {hud.nearbyPrompt && !hud.activeNpcId && (
            <div className="self-center pointer-events-auto">
              <button
                type="button"
                onClick={onInteractNearby}
                data-testid="interact-prompt-btn"
                className="ink-cta cursor-pointer flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-xs font-extrabold text-white shadow-xl"
              >
                <span className="px-1.5 py-0.5 rounded bg-stone-950/90 border border-amber-300 text-amber-300 text-[11px]">
                  E
                </span>
                {hud.nearbyPrompt.kind === 'portal' ? (
                  <DoorOpen className="w-4 h-4 text-amber-200" />
                ) : hud.nearbyPrompt.kind === 'beacon' ? (
                  <Sparkles className="w-4 h-4 text-cyan-200" />
                ) : (
                  <MessageSquare className="w-4 h-4 text-amber-200" />
                )}
                <span>{hud.nearbyPrompt.label}</span>
                <span className="hidden sm:inline text-[10px] font-semibold text-white/80">
                  · {hud.nearbyPrompt.sublabel}
                </span>
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-2">
            {/* Bottom-Left: Independent Armor Layer + Hand-Locked Item Hotbar */}
            <div className="pointer-events-auto ink-panel rounded-lg p-1.5 flex flex-wrap items-center gap-1 text-[11px] text-stone-100">
              <button
                type="button"
                onClick={() =>
                  onSetEquipment(
                    hud.armorId === 'none' ? 'gothic_plate' : 'none',
                    hud.weaponId,
                  )
                }
                className={`cursor-pointer flex items-center gap-1 px-2 py-1.5 rounded font-bold border transition-colors ${
                  hud.armorId === 'gothic_plate'
                    ? 'bg-red-700 border-red-400 text-white'
                    : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{hud.armorId === 'gothic_plate' ? 'Armadura' : 'Sem Arm.'}</span>
              </button>

              {hud.ownedItems.map((itemId) => {
                const spec = HELD_ITEMS[itemId];
                const active = hud.weaponId === itemId;
                return (
                  <button
                    key={itemId}
                    type="button"
                    onClick={() => onSetEquipment(hud.armorId, itemId)}
                    className={`cursor-pointer flex items-center gap-1.5 px-2 py-1.5 rounded font-bold border transition-colors ${
                      active
                        ? 'bg-stone-800 border-amber-400 text-white'
                        : 'bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: spec.accentHex }}
                    />
                    <span>{spec.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            {/* Bottom-Right: Camera Zoom Modes + Mouse Game Mode */}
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
        </div>

        {/* Mobile Touch Controls */}
        <div className="sm:hidden fixed inset-x-3 bottom-20 flex items-end justify-between pointer-events-none">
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
    </>
  );
}
