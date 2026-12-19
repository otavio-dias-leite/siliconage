import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Coins,
  Compass,
  DoorOpen,
  Drumstick,
  Gem,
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
import { DynamicJoystick } from './DynamicJoystick';
import { HELD_ITEMS } from '../game/ItemCatalog';
import {
  compositeLayeredChibi,
  loadSharedLayeredAtlas,
} from '../game/LayeredChibiActor';
import { BEACON_PALETTE } from '../game/WorldRegions';
import { isEmptyNatureStage } from '../game/WorldStage';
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
  onEatMeat?: () => void;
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
  onEatMeat,
}: HudProps) {
  const [rosterOpen, setRosterOpen] = useState(false);

  // Campos opcionais da frente engine (morte/respawn): leitura defensiva,
  // sem quebrar se HudState ainda não os tiver.
  const death = hud as HudState & { isDead?: boolean; respawnInSec?: number };
  const isDead = death.isDead === true || hud.hp <= 0;
  const respawnInSec = typeof death.respawnInSec === 'number' ? Math.max(0, Math.ceil(death.respawnInSec)) : null;
  // 'topdown' pode ainda não estar no union CameraMode: tratar como string extra.
  const cameraMode = hud.cameraMode as string;

  const hpPct = Math.min(100, Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100));
  const hungerPct = Math.min(100, Math.max(0, Math.round(hud.hunger)));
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

      {/* Vinheta de vida baixa */}
      {!isDead && hpPct <= 25 && (
        <div className="sa-low-hp fixed inset-0 z-30 pointer-events-none" aria-hidden="true" />
      )}

      {/* Overlay de morte / respawn */}
      {isDead && (
        <div
          data-testid="death-overlay"
          role="alert"
          className="fixed inset-0 z-40 pointer-events-none flex flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_center,rgba(60,4,14,0.55),rgba(8,4,10,0.88))] text-center px-6"
        >
          <p className="ink-outline-text text-4xl sm:text-6xl font-extrabold uppercase tracking-wider text-red-500">
            Você caiu
          </p>
          <p className="text-sm sm:text-base font-bold text-stone-200">
            {respawnInSec !== null
              ? `Renascendo em ${respawnInSec}s…`
              : 'Renascendo…'}
          </p>
          {respawnInSec !== null && (
            <p className="font-tabular text-6xl sm:text-7xl font-extrabold text-white drop-shadow-[0_4px_0_rgba(20,17,24,0.8)]">
              {respawnInSec}
            </p>
          )}
        </div>
      )}

      <div
        className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-4"
        data-testid="game-hud"
      >
        {/* Top Row: Character Plaque + Contextual World Banner + Online Roster & Controls */}
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left Character Plaque */}
          <div className="sa-panel pointer-events-auto rounded-xl p-3 flex items-center gap-3 text-stone-100 w-[min(340px,72vw)]">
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
                <div
                  className={`sa-bar h-3 flex-1 rounded-full ${hpPct <= 25 ? 'sa-bar-danger' : ''}`}
                  role="progressbar" aria-label="Vida" aria-valuenow={hpPct} aria-valuemin={0} aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-red-800 via-red-600 to-rose-400"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-rose-200 font-tabular">{hud.hp}/{hud.maxHp}</span>
              </div>

              {/* Alpha 1.0 survival: fome + carne (fora no campo vazio) */}
              {!isEmptyNatureStage() && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className={`flex items-center gap-0.5 text-[10px] font-extrabold shrink-0 ${hungerPct <= 25 ? 'text-red-300' : 'text-amber-300'}`}>
                  <Drumstick className="w-3 h-3" /> Fome
                </span>
                <div
                  className={`sa-bar h-2.5 flex-1 rounded-full ${hungerPct <= 25 ? 'sa-bar-danger' : ''}`}
                  role="progressbar" aria-label="Fome" aria-valuenow={hungerPct} aria-valuemin={0} aria-valuemax={100}
                >
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-700 via-amber-500 to-yellow-300" style={{ width: `${hungerPct}%` }} />
                </div>
                <span className="text-[10px] font-bold text-amber-200 font-tabular shrink-0">{hungerPct}%</span>
                <button type="button" onClick={onEatMeat} disabled={hud.meat <= 0}
                  className="ink-button cursor-pointer px-2 py-0.5 rounded-full text-[10px] font-extrabold text-red-100 disabled:opacity-40 shrink-0"
                  aria-label="Comer carne do bolso"
                  title={hud.meat > 0 ? 'Comer carne: restaura fome e +10 HP' : 'Sem carne — derrote criaturas para dropar'}>
                  Carne ×{hud.meat}
                </button>
                {hud.mounted && (
                  <span className="sa-chip bg-amber-950/90 text-[10px] text-amber-200 shrink-0" title="Você está montado — [E] perto do cavalo desmonta">
                    Montado
                  </span>
                )}
              </div>

              )}

              {/* XP Bar */}
              <div
                className="sa-bar mt-2 h-2 w-full rounded-full"
                role="progressbar" aria-label="Experiência" aria-valuenow={xpPct} aria-valuemin={0} aria-valuemax={100}
                title={`XP ${hud.xp}/${hud.xpToNext}`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-stone-300 font-tabular">
                <span className="truncate" title={hud.zoneName ?? hud.locationLabel}>
                  {hud.locationLabel}
                  {hud.zoneName && hud.zoneName !== hud.locationLabel ? ` · ${hud.zoneName}` : ''}
                </span>
                {!isEmptyNatureStage() && (
                  <span className="text-emerald-300 font-bold shrink-0">
                    Slimes: {hud.slimesDefeated}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Center Contextual Banners: Vehicle Interior / Infinite Ocean / Quest / Live World Feed */}
          <div className={`${isEmptyNatureStage() ? 'hidden' : 'hidden md:flex'} flex-col items-center gap-1.5 max-w-md`}>
            {hud.inVehicle && (
              <div
                data-testid="vehicle-banner"
                className="ink-panel px-3.5 py-1.5 rounded-xl text-xs font-bold text-amber-200 flex items-center gap-2"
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
                className="ink-panel px-3.5 py-1.5 rounded-xl text-xs font-bold text-cyan-200 flex items-center gap-2"
              >
                <Waves className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Mar Infinito · Sem barreiras</span>
              </div>
            )}

            {hud.quest.accepted && !hud.quest.completed && (
              <div className="ink-panel px-3 py-1.5 rounded-xl text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 font-tabular">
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
                className="ink-panel px-3 py-1.5 rounded-xl text-[11px] text-stone-200 flex items-center gap-2"
              >
                <span
                  className="sa-beacon-dot w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: beaconPal.hex, color: beaconPal.hex }}
                  title={`Farol Silícico: ${beaconPal.label}`}
                />
                <span className="truncate max-w-[360px]">
                  {hud.worldFeed[0]?.message || hud.worldGlobal.lastActionText}
                </span>
              </div>
            )}
          </div>

          {/* Top-Right Compact Action Bar + Clickable Live Online Players Roster */}
          <div className="pointer-events-auto relative flex items-center gap-1.5">
            {!isEmptyNatureStage() && (
            <button
              type="button"
              onClick={() => setRosterOpen((v) => !v)}
              aria-label={`Farol Silícico: cor atual ${beaconPal.label}. Abrir estado do mundo`}
              title={`Farol Silícico da praça — cor atual: ${beaconPal.label} (vale para todo o mundo)`}
              className="ink-panel cursor-pointer hidden sm:flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-extrabold text-stone-200"
            >
              <Gem className="w-3.5 h-3.5" style={{ color: beaconPal.hex }} />
              <span className="hidden lg:inline">Farol</span>
              <span style={{ color: beaconPal.hex }}>{beaconPal.shortLabel}</span>
              <span
                className="sa-beacon-dot w-2 h-2 rounded-full"
                style={{ backgroundColor: beaconPal.hex, color: beaconPal.hex }}
              />
            </button>
            )}
            <button
              type="button"
              onClick={() => setRosterOpen((v) => !v)}
              aria-expanded={rosterOpen}
              aria-label="Ver jogadores online e estado do mundo"
              className="ink-panel cursor-pointer px-2.5 py-2 rounded-xl text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 font-tabular"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{hud.onlinePlayersCount}</span>
              <span className="hidden sm:inline text-stone-200">
                {hud.isOnlineMode ? 'Online' : 'Local'}
              </span>
            </button>

            {!isEmptyNatureStage() && (
            <button
              type="button"
              onClick={onOpenWorldMap}
              aria-label="Abrir Mapa do Mundo"
              className="ink-button cursor-pointer flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold text-amber-200"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mapa (M)</span>
            </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
              className="ink-button cursor-pointer p-2 rounded-xl text-stone-200"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              aria-label="Pausar jogo"
              className="ink-button cursor-pointer p-2 rounded-xl text-stone-200"
            >
              <Pause className="w-4 h-4" />
            </button>

            {/* Dropdown: Shared Online World Roster & Collective World Impact */}
            {rosterOpen && (
              <div
                data-testid="online-roster-panel"
                className="sa-panel sa-modal-in absolute right-0 top-12 w-72 rounded-2xl p-3.5 text-stone-100 z-30 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-white">
                  <span className="flex items-center gap-1.5">
                    <Globe2 className="w-3.5 h-3.5 text-cyan-400" />
                    Mundo Compartilhado
                  </span>
                  <span className={hud.isOnlineMode ? 'text-emerald-400' : 'text-amber-300'}>
                    {hud.isOnlineMode ? 'Vercel Live' : 'Sessão Local'}
                  </span>
                </div>

                <div className="rounded bg-stone-950/90 border border-stone-800 p-2 text-[11px] space-y-1 font-tabular">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-stone-400">
                      <Gem className="w-3.5 h-3.5" style={{ color: beaconPal.hex }} />
                      Farol Silícico
                    </span>
                    <span className="flex items-center gap-1.5 font-extrabold" style={{ color: beaconPal.hex }}>
                      <span
                        className="sa-beacon-dot w-2 h-2 rounded-full"
                        style={{ backgroundColor: beaconPal.hex, color: beaconPal.hex }}
                      />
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
                  <div className="sa-scroll space-y-1 max-h-32 overflow-y-auto pr-1">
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
                    <div className="sa-scroll space-y-1 max-h-28 overflow-y-auto pr-1">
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
          <div
            key={hud.toastKey ?? hud.toastText}
            role="status"
            className="sa-toast self-center sa-panel flex max-w-[92vw] items-center gap-2.5 rounded-2xl px-4 py-2.5 text-center text-xs font-extrabold text-stone-100 shadow-xl"
            style={hud.toastAccentHex ? { borderColor: hud.toastAccentHex } : undefined}
          >
            {hud.toastAccentHex && (
              <span
                className="sa-beacon-dot h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: hud.toastAccentHex, color: hud.toastAccentHex }}
              />
            )}
            <span>{hud.toastText}</span>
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
                className="ink-cta sa-prompt cursor-pointer flex max-w-[94vw] items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs font-extrabold text-white shadow-xl"
              >
                <span className="px-2 py-0.5 rounded-md bg-stone-950/90 border-2 border-amber-300 text-amber-300 text-[11px] shadow-[0_2px_0_rgba(0,0,0,0.6)]">
                  E
                </span>
                {hud.nearbyPrompt.kind === 'mount' ? (
                  <Sparkles className="w-4 h-4 text-amber-200" />
                ) : hud.nearbyPrompt.kind === 'portal' ? (
                  <DoorOpen className="w-4 h-4 text-amber-200" />
                ) : hud.nearbyPrompt.kind === 'beacon' ? (
                  <Gem className="w-4 h-4 shrink-0" style={{ color: beaconPal.hex }} />
                ) : (
                  <MessageSquare className="w-4 h-4 text-amber-200" />
                )}
                <span className="text-left leading-tight">
                  <span className="block">{hud.nearbyPrompt.label}</span>
                  <span className="block text-[10px] font-semibold text-white/85">
                    {hud.nearbyPrompt.sublabel}
                  </span>
                </span>
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-2">
            {/* Bottom-Left: Independent Armor Layer + Hand-Locked Item Hotbar */}
            <div className="pointer-events-auto sa-panel rounded-2xl p-1.5 flex flex-wrap items-center gap-1 text-[11px] text-stone-100">
              <button
                type="button"
                aria-pressed={hud.armorId === 'gothic_plate'}
                title={hud.armorId === 'gothic_plate' ? 'Remover a Armadura Gótica' : 'Vestir a Armadura Gótica'}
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
                    aria-pressed={active}
                    title={`${spec.name} — ${spec.description}`}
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
                className={`ink-button cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold ${
                  hud.pointerLocked ? 'text-emerald-300 border-emerald-500' : 'text-stone-200'
                }`}
              >
                <MousePointer className="w-3.5 h-3.5" />
                {hud.pointerLocked ? 'Modo Mouse Ativo (ESC solta)' : 'Modo Mouse Livre'}
              </button>

              <div
                className="sa-panel rounded-2xl p-1 flex items-center gap-1"
                role="group"
                aria-label="Modo de câmera"
              >
                <Camera className="w-3.5 h-3.5 text-stone-400 mx-1 hidden sm:block" />
                {(
                  [
                    { id: 'first', label: '1ª Pessoa' },
                    { id: 'third', label: '3ª Pessoa' },
                    { id: 'tactical', label: 'Tática' },
                    // Câmera de cima (frente engine): cast mantém compatibilidade
                    // enquanto 'topdown' não entra no union CameraMode.
                    { id: 'topdown', label: 'Top-Down' },
                  ] as const
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    aria-pressed={cameraMode === cam.id}
                    onClick={() => onSetCameraMode(cam.id as CameraMode)}
                    className={`cursor-pointer px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                      cameraMode === cam.id
                        ? 'bg-red-700 text-white shadow-[inset_0_1px_0_rgba(255,195,195,0.4)]'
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

        {/* Alpha 1.0: joystick dinâmico + botões em % da tela (mobile/tablet) */}
        <div className="touch-controls fixed inset-x-[3vmin] bottom-[5vmin] items-end justify-between pointer-events-none z-20">
          <DynamicJoystick onMove={onTouchMove} />
          <div className="pointer-events-auto flex items-center gap-[2vmin] ml-auto">
            <button type="button" onPointerDown={() => onTouchDash()}
              className="ink-button rounded-full font-extrabold text-red-200"
              style={{ width: '13vmin', height: '13vmin', fontSize: '2.4vmin' }}>DASH</button>
            <button type="button" onPointerDown={() => onTouchJump(true)} onPointerUp={() => onTouchJump(false)}
              className="ink-button rounded-full font-extrabold text-white"
              style={{ width: '13vmin', height: '13vmin', fontSize: '2.4vmin' }}>PULO</button>
            <button type="button" onPointerDown={() => onTouchAttack()}
              className="ink-cta rounded-full font-extrabold text-white"
              style={{ width: '16vmin', height: '16vmin', fontSize: '2.6vmin' }}>ATACAR</button>
          </div>
        </div>
      </div>
    </>
  );
}
