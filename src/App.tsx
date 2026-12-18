import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AuthModal } from './components/AuthModal';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { FirstPersonWeaponOverlay } from './components/FirstPersonWeaponOverlay';
import { Hud } from './components/Hud';
import { OptionsModal } from './components/OptionsModal';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapScreen } from './components/WorldMapScreen';
import {
  SiliconAgeEngine,
  type CharacterLiveSnapshot,
} from './game/Engine';
import {
  clearWorldPresence,
  deleteCharacterSlot,
  loadCharacterSlots,
  publishWorldPresence,
  saveCharacterSlot,
  signOutAccount,
  subscribeAuthChanges,
  subscribeWorldPresence,
} from './game/FirebaseMultiplayer';
import { REGIONS } from './game/WorldRegions';
import type {
  ArmorId,
  CameraMode,
  CharacterSlotData,
  EyeTone,
  GamePhase,
  HairTone,
  HudState,
  RegionId,
  WeaponId,
} from './game/types';

const LOCAL_SLOTS_KEY = 'silicon_age_local_slots_v2';

function loadLocalSlots(): Array<CharacterSlotData | null> {
  try {
    const raw = localStorage.getItem(LOCAL_SLOTS_KEY);
    if (!raw) return [null, null, null, null];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 4) return parsed;
  } catch {
    // Ignore storage read errors
  }
  return [null, null, null, null];
}

function saveLocalSlots(slots: Array<CharacterSlotData | null>) {
  try {
    localStorage.setItem(LOCAL_SLOTS_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage quota errors
  }
}

const INITIAL_HUD: HudState = {
  phase: 'title',
  characterName: 'Viajante',
  level: 1,
  xp: 0,
  xpToNext: 100,
  slimesDefeated: 0,
  region: 'meadow',
  regionName: 'Pradaria Primária',
  inVehicle: false,
  vehicleLabel: '',
  inInfiniteSea: false,
  pointerLocked: false,
  animState: 'idle',
  direction: 'S',
  cameraMode: 'third',
  armorId: 'none',
  weaponId: 'gothic_sword',
  attackProgress: -1,
  isMoving: false,
  muted: false,
  dashReadyPct: 100,
  onlinePlayersCount: 1,
  isOnlineMode: false,
  playerX: 0,
  playerZ: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SiliconAgeEngine | null>(null);

  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [phase, setPhaseState] = useState<GamePhase>('title');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [mouseSensitivity, setMouseSensitivity] = useState(1.0);

  // Auth & Account Character Slots state
  const [user, setUser] = useState<User | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [slots, setSlots] = useState<Array<CharacterSlotData | null>>([null, null, null, null]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [activeSlot, setActiveSlot] = useState<CharacterSlotData | null>(null);

  // Refs for stable callbacks inside Three.js & timers without re-mounting WebGL!
  const userRef = useRef<User | null>(null);
  const guestRef = useRef(false);
  const activeSlotRef = useRef<CharacterSlotData | null>(null);
  const phaseRef = useRef<GamePhase>('title');
  const slotsRef = useRef<Array<CharacterSlotData | null>>(slots);

  userRef.current = user;
  guestRef.current = guestMode;
  activeSlotRef.current = activeSlot;
  phaseRef.current = phase;
  slotsRef.current = slots;

  const setPhase = useCallback((next: GamePhase) => {
    setPhaseState(next);
    engineRef.current?.setPhase(next);
  }, []);

  const persistProgress = useCallback((snapshot: CharacterLiveSnapshot) => {
    const slot = activeSlotRef.current;
    if (!slot) return;
    const updated: CharacterSlotData = {
      ...slot,
      region: snapshot.region,
      level: snapshot.level,
      xp: snapshot.xp,
      slimesDefeated: snapshot.slimesDefeated,
      posX: snapshot.posX,
      posY: snapshot.posY,
      posZ: snapshot.posZ,
      armorId: snapshot.appearance.armorId,
      weaponId: snapshot.appearance.weaponId,
    };
    setActiveSlot(updated);

    const nextSlots = [...slotsRef.current];
    nextSlots[updated.slotIndex] = updated;
    setSlots(nextSlots);

    if (userRef.current && !guestRef.current) {
      void saveCharacterSlot(userRef.current.uid, updated, false).catch(() => {});
    } else {
      saveLocalSlots(nextSlots);
    }
  }, []);

  // Mount Three.js WebGL Engine ONCE!
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SiliconAgeEngine(container, (nextHud) => {
      setHud(nextHud);
      setPhaseState(nextHud.phase);
    }, {
      onProgressChange: (snap) => persistProgress(snap),
      onOpenWorldMap: () => setPhase('worldmap'),
    });
    engineRef.current = engine;

    // Support `?autostart=1` query parameter for automated verification straight into gameplay!
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const demoSlot: CharacterSlotData = {
        slotIndex: 0,
        ownerId: 'guest',
        name: 'Kaelen',
        hairTone: 'obsidian',
        eyeTone: 'crimson',
        region: 'meadow',
        armorId: 'none',
        weaponId: 'gothic_sword',
        level: 1,
        xp: 0,
        slimesDefeated: 0,
        posX: REGIONS.meadow.spawnX,
        posY: 0,
        posZ: REGIONS.meadow.spawnZ,
      };
      setGuestMode(true);
      setActiveSlot(demoSlot);
      engine.loadCharacterIntoWorld(demoSlot, true);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [persistProgress, setPhase]);

  // Real Firebase Auth Listener
  useEffect(() => {
    const unsub = subscribeAuthChanges((fbUser) => {
      setUser(fbUser);
      engineRef.current?.setOnlineMode(Boolean(fbUser));

      if (fbUser) {
        setGuestMode(false);
        setSlotsLoading(true);
        loadCharacterSlots(fbUser.uid)
          .then((loaded) => {
            setSlots(loaded);
            setSlotsLoading(false);
          })
          .catch(() => {
            setSlots([null, null, null, null]);
            setSlotsLoading(false);
          });

        // If the user just logged in from the AuthModal, go straight to Character Slots!
        if (phaseRef.current === 'auth') {
          setPhase('characters');
        }
      }
    });
    return () => unsub();
  }, [setPhase]);

  // Real-time Online Multiplayer Presence (Firestore `world_presence` onSnapshot + throttled 1.2s heartbeat)
  useEffect(() => {
    if (!user || guestMode) {
      engineRef.current?.updateRemotePlayers([]);
      return;
    }

    const unsubPresence = subscribeWorldPresence(user.uid, (remotes) => {
      engineRef.current?.updateRemotePlayers(remotes);
    });

    const interval = window.setInterval(() => {
      if (phaseRef.current !== 'playing' || !engineRef.current) return;
      const snap = engineRef.current.getCurrentCharacterSnapshot();
      void publishWorldPresence(user.uid, {
        characterName: snap.characterName,
        region: snap.region,
        x: snap.posX,
        y: snap.posY,
        z: snap.posZ,
        facingAngle: snap.facingAngle,
        animState: snap.animState,
        armorId: snap.appearance.armorId,
        weaponId: snap.appearance.weaponId,
        hairTone: snap.appearance.hairTone,
        eyeTone: snap.appearance.eyeTone,
      }).catch(() => {});
    }, 1200);

    const onBeforeUnload = () => {
      void clearWorldPresence(user.uid);
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      unsubPresence();
      clearInterval(interval);
      window.removeEventListener('beforeunload', onBeforeUnload);
      void clearWorldPresence(user.uid);
    };
  }, [user, guestMode]);

  // Handlers
  const handlePlayFromTitle = () => {
    if (user || guestMode) {
      if (guestMode && !user) {
        setSlots(loadLocalSlots());
      }
      setPhase('characters');
    } else {
      setPhase('auth');
    }
  };

  const handleContinueOffline = () => {
    setGuestMode(true);
    engineRef.current?.setOnlineMode(false);
    setSlots(loadLocalSlots());
    setPhase('characters');
  };

  const handleCreateCharacter = async (
    slotIndex: number,
    name: string,
    hairTone: HairTone,
    eyeTone: EyeTone,
  ) => {
    const newSlot: CharacterSlotData = {
      slotIndex,
      ownerId: user ? user.uid : 'guest',
      name,
      hairTone,
      eyeTone,
      region: 'meadow',
      armorId: 'none', // Always begins unarmored!
      weaponId: 'gothic_sword',
      level: 1,
      xp: 0,
      slimesDefeated: 0,
      posX: REGIONS.meadow.spawnX,
      posY: 0,
      posZ: REGIONS.meadow.spawnZ,
    };

    const nextSlots = [...slots];
    nextSlots[slotIndex] = newSlot;
    setSlots(nextSlots);
    setActiveSlot(newSlot);

    if (user && !guestMode) {
      await saveCharacterSlot(user.uid, newSlot, true);
    } else {
      saveLocalSlots(nextSlots);
    }

    // After creating a character, open the Huge World Map to pick arrival region & vehicle!
    setPhase('worldmap');
  };

  const handleContinueCharacter = (slot: CharacterSlotData) => {
    setActiveSlot(slot);
    engineRef.current?.loadCharacterIntoWorld(slot, false);
  };

  const handleOpenMapForSlot = (slot: CharacterSlotData) => {
    setActiveSlot(slot);
    setPhase('worldmap');
  };

  const handleDeleteSlot = async (slotIndex: number) => {
    const nextSlots = [...slots];
    nextSlots[slotIndex] = null;
    setSlots(nextSlots);
    if (activeSlot?.slotIndex === slotIndex) {
      setActiveSlot(null);
    }
    if (user && !guestMode) {
      await deleteCharacterSlot(user.uid, slotIndex);
    } else {
      saveLocalSlots(nextSlots);
    }
  };

  const handleEmbarkRegion = (regionId: RegionId) => {
    const base = activeSlot;
    if (!base) return;
    const reg = REGIONS[regionId];
    const updated: CharacterSlotData = {
      ...base,
      region: regionId,
      posX: reg.spawnX,
      posY: 0,
      posZ: reg.spawnZ,
    };
    setActiveSlot(updated);
    const nextSlots = [...slots];
    nextSlots[updated.slotIndex] = updated;
    setSlots(nextSlots);

    if (user && !guestMode) {
      void saveCharacterSlot(user.uid, updated, false).catch(() => {});
    } else {
      saveLocalSlots(nextSlots);
    }

    // Spawn player INSIDE the chosen region's arrival transport (Train, Armored Train, Zeppelin, or Ship)!
    engineRef.current?.loadCharacterIntoWorld(updated, true);
  };

  const handleSetEquipment = (armorId: ArmorId, weaponId: WeaponId) => {
    engineRef.current?.setEquipment(armorId, weaponId);
  };

  const handleSetCameraMode = (mode: CameraMode) => {
    engineRef.current?.setCameraMode(mode);
  };

  const handleChangeSensitivity = (val: number) => {
    setMouseSensitivity(val);
    engineRef.current?.setMouseSensitivity(val);
  };

  const handleSignOut = async () => {
    if (user) {
      await signOutAccount().catch(() => {});
    }
    setUser(null);
    setGuestMode(false);
    setActiveSlot(null);
    setSlots([null, null, null, null]);
    setOptionsOpen(false);
    setPhase('title');
  };

  const accountLabel = user
    ? user.displayName || user.email || 'Jogador Online'
    : guestMode
      ? 'Visitante (Local)'
      : null;

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Persistent Full-Viewport 2.5D Three.js Canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Title Screen: Jogar, Opções, Sair */}
      {phase === 'title' && (
        <TitleScreen
          onPlay={handlePlayFromTitle}
          onOpenOptions={() => setOptionsOpen(true)}
          onExit={() => setPhase('exited')}
          accountLabel={accountLabel}
        />
      )}

      {/* Account Login / Registration (Google + Email & Password + Guest) */}
      {phase === 'auth' && (
        <AuthModal
          onBack={() => setPhase('title')}
          onContinueOffline={handleContinueOffline}
        />
      )}

      {/* 4 Account Character Slots (All start empty; left/right carousel + unarmored creation) */}
      {phase === 'characters' && (
        <CharacterSelectScreen
          slots={slots}
          loading={slotsLoading}
          accountLabel={accountLabel || 'Visitante'}
          isOnline={Boolean(user && !guestMode)}
          onBack={() => setPhase('title')}
          onContinueCharacter={handleContinueCharacter}
          onCreateCharacter={handleCreateCharacter}
          onOpenWorldMapForSlot={handleOpenMapForSlot}
          onDeleteSlot={handleDeleteSlot}
        />
      )}

      {/* Fullscreen Illustrated World Map with Trem, Trem Blindado, Zepelim & Navio */}
      {phase === 'worldmap' && activeSlot && (
        <WorldMapScreen
          characterName={activeSlot.name}
          currentRegion={activeSlot.region}
          onBack={() => setPhase('characters')}
          onEmbarkRegion={handleEmbarkRegion}
        />
      )}

      {/* Active Gameplay: 1st-Person Weapon Viewmodel Overlay + HUD */}
      {phase === 'playing' && (
        <>
          <FirstPersonWeaponOverlay
            visible={hud.cameraMode === 'first'}
            weaponId={hud.weaponId}
            isMoving={hud.isMoving}
            attackProgress={hud.attackProgress}
          />
          <Hud
            hud={hud}
            appearance={{
              hairTone: activeSlot?.hairTone ?? 'obsidian',
              eyeTone: activeSlot?.eyeTone ?? 'crimson',
              armorId: hud.armorId,
              weaponId: hud.weaponId,
            }}
            onSetCameraMode={handleSetCameraMode}
            onSetEquipment={handleSetEquipment}
            onOpenWorldMap={() => setPhase('worldmap')}
            onTogglePause={() => engineRef.current?.togglePause()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onRequestMouseLock={() => engineRef.current?.requestMouseLock()}
            onTouchMove={(x, z, s) => engineRef.current?.setTouchMove(x, z, s)}
            onTouchJump={(p) => engineRef.current?.triggerTouchJump(p)}
            onTouchDash={() => engineRef.current?.triggerTouchDash()}
            onTouchAttack={() => engineRef.current?.triggerTouchAttack()}
          />
        </>
      )}

      {/* Pause Overlay */}
      {phase === 'paused' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Jogo Pausado"
        >
          <div className="ink-panel w-full max-w-xs rounded-xl p-6 text-center text-stone-100">
            <h2 className="text-xl font-extrabold uppercase tracking-wider text-white">
              Pausado
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              {hud.characterName} · {hud.regionName}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setPhase('playing')}
                className="ink-cta cursor-pointer py-2.5 rounded text-sm font-extrabold uppercase text-white"
              >
                Continuar
              </button>
              <button
                type="button"
                onClick={() => setPhase('worldmap')}
                className="ink-button cursor-pointer py-2.5 rounded text-xs font-bold uppercase text-amber-200"
              >
                Mapa do Mundo
              </button>
              <button
                type="button"
                onClick={() => setOptionsOpen(true)}
                className="ink-button cursor-pointer py-2.5 rounded text-xs font-bold uppercase text-stone-200"
              >
                Opções
              </button>
              <button
                type="button"
                onClick={() => setPhase('characters')}
                className="ink-button cursor-pointer py-2.5 rounded text-xs font-bold uppercase text-stone-300"
              >
                Trocar Personagem
              </button>
              <button
                type="button"
                onClick={() => setPhase('title')}
                className="ink-button cursor-pointer py-2.5 rounded text-xs font-bold uppercase text-red-300"
              >
                Menu Inicial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Exit Screen (replaces window.close safely in web/iframe) */}
      {phase === 'exited' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#121018]/95 p-6"
          data-testid="exited-screen"
        >
          <div className="ink-panel max-w-sm w-full rounded-xl p-7 text-center text-stone-100">
            <h2 className="text-2xl font-extrabold text-white">Sessão Encerrada</h2>
            <p className="mt-2 text-xs text-stone-300">
              Seu progresso foi salvo com segurança. Você pode fechar esta aba ou retornar ao mundo quando quiser.
            </p>
            <button
              type="button"
              onClick={() => setPhase('title')}
              className="ink-cta mt-6 cursor-pointer px-6 py-3 rounded text-xs font-extrabold uppercase tracking-wider text-white"
            >
              Voltar ao Início
            </button>
          </div>
        </div>
      )}

      {/* Shared Options Modal */}
      <OptionsModal
        open={optionsOpen}
        muted={hud.muted}
        mouseSensitivity={mouseSensitivity}
        cameraMode={hud.cameraMode}
        accountEmail={user?.email || (guestMode ? 'Modo Visitante (Local)' : null)}
        onClose={() => setOptionsOpen(false)}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onChangeSensitivity={handleChangeSensitivity}
        onChangeCameraMode={handleSetCameraMode}
        onSignOut={handleSignOut}
      />
    </div>
  );
}
