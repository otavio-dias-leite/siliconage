import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { FirstPersonWeaponOverlay } from './components/FirstPersonWeaponOverlay';
import { Hud } from './components/Hud';
import { LandscapeGate } from './components/LandscapeGate';
import { FederationBadge } from './components/FederationBadge';
import type { AlphaCreationChoices } from './components/SchoolPicker';
import { NpcDialogueModal } from './components/NpcDialogueModal';
import { OptionsModal } from './components/OptionsModal';
import { TitleScreen } from './components/TitleScreen';
import { WorldChat } from './components/WorldChat';
import { WorldMapScreen } from './components/WorldMapScreen';
import {
  SiliconAgeEngine,
  type CharacterLiveSnapshot,
  type WorldImpactPayload,
} from './game/Engine';
import {
  clearWorldPresence,
  deleteCharacterSlot,
  loadCharacterSlots,
  publishWorldActionEvent,
  publishWorldGlobalState,
  publishWorldPresence,
  publishWorldSlimeState,
  saveCharacterSlot,
  signOutAccount,
  signInAsGuest,
  subscribeAuthChanges,
  subscribeWorldActionEvents,
  subscribeWorldGlobalState,
  subscribeWorldPresence,
  subscribeWorldSlimes,
} from './game/FirebaseMultiplayer';
import { subscribeWorldConfig } from './game/AdminWorldConfig';
import { PRESENCE_CLAIM_TIMEOUT_MS, resolveCharacterId, shouldPublishPresenceHeartbeat, withTimeout } from './game/MultiplayerLease';
import { characterSlotsLoadErrorMessage } from './game/CharacterSlots';
import { subscribeFirebasePersonas, type FirebasePersonaPreset } from './game/FirebasePersonas';
import { REGIONS } from './game/WorldRegions';
import { isEmptyNatureStage } from './game/WorldStage';
import type {
  ArmorId,
  CameraMode,
  CharacterSlotData,
  EyeTone,
  GamePhase,
  HairTone,
  HeldItemId,
  HudState,
  RegionId,
  WorldSlimeSyncState,
} from './game/types';

const LOCAL_SLOTS_KEY = 'silicon_age_local_slots_v2';

function loadLocalSlots(): Array<CharacterSlotData | null> {
  try {
    const raw = localStorage.getItem(LOCAL_SLOTS_KEY);
    if (!raw) return [null, null, null, null];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 4) {
      return parsed.map((slot: CharacterSlotData | null) =>
        slot ? { ...slot, characterId: resolveCharacterId(slot.characterId) } : null);
    }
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
  hp: 85,
  maxHp: 100,
  gold: 65,
  slimesDefeated: 0,
  region: 'meadow',
  location: 'overworld',
  locationLabel: 'Vila da Pradaria',
  inVehicle: false,
  vehicleLabel: '',
  inInfiniteSea: false,
  pointerLocked: false,
  animState: 'idle',
  direction: 'S',
  cameraMode: 'third',
  armorId: 'none',
  weaponId: 'gothic_sword',
  ownedItems: ['none', 'gothic_sword'],
  ownedArmor: false,
  attackProgress: -1,
  isMoving: false,
  muted: false,
  dashReadyPct: 100,
  onlinePlayersCount: 1,
  onlineRoster: [],
  isOnlineMode: false,
  playerX: 0,
  playerZ: 0,
  nearbyPrompt: null,
  activeNpcId: null,
  quest: {
    id: 'slime_hunt',
    title: 'Caçada aos Slimes',
    targetCount: 3,
    progress: 0,
    accepted: false,
    completed: false,
    rewardGold: 80,
    rewardXp: 100,
  },
  worldGlobal: {
    beaconColor: 'cyan',
    totalSlimesSlain: 0,
    tavernCheersCount: 0,
    lastHeroUid: '',
    lastHeroName: 'Mundo',
    lastActionText: 'O Farol Silícico aguarda os viajantes.',
    updatedAtMs: Date.now(),
  },
  worldFeed: [],
  transitionFade: 0,
  toastText: null,
  hunger: 100,
  meat: 1,
  mounted: false,
  ownedSaddle: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SiliconAgeEngine | null>(null);

  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [phase, setPhaseState] = useState<GamePhase>('title');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mouseSensitivity, setMouseSensitivity] = useState(1.0);

  const [user, setUser] = useState<User | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [slots, setSlots] = useState<Array<CharacterSlotData | null>>([null, null, null, null]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsLoadError, setSlotsLoadError] = useState<string | null>(null);
  const [activeSlot, setActiveSlot] = useState<CharacterSlotData | null>(null);
  const [firebasePersonas, setFirebasePersonas] = useState<FirebasePersonaPreset[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [enteringWorld, setEnteringWorld] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  // Aviso de entrada some sozinho (e tem botão de fechar): nunca fica
  // pendurado sobre a seleção por minutos.
  useEffect(() => {
    if (!entryError) return;
    const t = window.setTimeout(() => setEntryError(null), 7000);
    return () => window.clearTimeout(t);
  }, [entryError]);

  const userRef = useRef<User | null>(null);
  const guestRef = useRef(false);
  const activeSlotRef = useRef<CharacterSlotData | null>(null);
  const presenceConflictRef = useRef(false);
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

  const reportSaveError = useCallback((error: unknown) => {
    console.error('Could not save character progress:', error);
    setSaveError('Não foi possível salvar seu progresso. Verifique a conexão; o jogo tentará novamente no próximo salvamento.');
  }, []);

  /**
   * Claims the character's multiplayer lease before entering the world.
   * Never hangs silently: the button shows a loading state, a stalled claim
   * times out, and failures surface as a visible, retryable error.
   */
  const claimPresenceOrReport = useCallback(async (
    uid: string,
    slot: CharacterSlotData,
    location: 'overworld',
  ): Promise<boolean> => {
    setEnteringWorld(true);
    setEntryError(null);
    try {
      await withTimeout(
        publishWorldPresence(uid, resolveCharacterId(slot.characterId), {
          characterName: slot.name, region: slot.region, location,
          x: slot.posX, y: slot.posY, z: slot.posZ, facingAngle: 0, animState: 'idle',
          armorId: slot.armorId, weaponId: slot.weaponId,
          hairTone: slot.hairTone, eyeTone: slot.eyeTone,
        }),
        PRESENCE_CLAIM_TIMEOUT_MS,
        'A conexão com o mundo demorou demais. Verifique sua internet e tente entrar novamente.',
      );
      return true;
    } catch (error) {
      console.error('Could not claim character presence:', error);
      setEntryError(error instanceof Error ? error.message : 'Não foi possível conectar este personagem. Tente novamente.');
      return false;
    } finally {
      setEnteringWorld(false);
    }
  }, []);

  const persistProgress = useCallback((snapshot: CharacterLiveSnapshot) => {
    const slot = activeSlotRef.current;
    if (!slot) return;
    const updated: CharacterSlotData = {
      ...slot,
      characterId: resolveCharacterId(slot.characterId),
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
      // Presence is renewed by the single interval publisher below (1.1s,
      // well under the 5s lease expiry); publishing here too caused
      // concurrent lease writes that hid real conflicts.
      void saveCharacterSlot(userRef.current.uid, updated, false)
        .then(() => setSaveError(null))
        .catch(reportSaveError);
    } else {
      saveLocalSlots(nextSlots);
    }
  }, [reportSaveError]);

  const handleSlimesChanged = useCallback((changedSlimes: WorldSlimeSyncState[]) => {
    const fbUser = userRef.current;
    if (!fbUser || guestRef.current) return;
    const charName = activeSlotRef.current?.name || 'Viajante';
    for (const s of changedSlimes) {
      void publishWorldSlimeState(fbUser.uid, charName, s)
        .catch((error) => console.error('Could not publish slime state:', error));
    }
  }, []);

  const handleWorldImpact = useCallback((impact: WorldImpactPayload) => {
    const fbUser = userRef.current;
    if (!fbUser || guestRef.current) return;
    const charName = activeSlotRef.current?.name || 'Viajante';
    if (impact.nextGlobal) {
      void publishWorldGlobalState(fbUser.uid, charName, impact.nextGlobal)
        .catch((error) => console.error('Could not publish world state:', error));
    }
    void publishWorldActionEvent(fbUser.uid, {
      actorName: charName,
      kind: impact.kind,
      region: impact.region,
      location: impact.location,
      x: impact.x,
      z: impact.z,
      message: impact.message,
      accentHex: impact.accentHex,
    }).catch((error) => console.error('Could not publish world event:', error));
  }, []);

  // Mount Three.js WebGL Engine ONCE!
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SiliconAgeEngine(
      container,
      (nextHud) => {
        setHud(nextHud);
        setPhaseState(nextHud.phase);
      },
      {
        onProgressChange: (snap) => persistProgress(snap),
        onOpenWorldMap: () => { if (!isEmptyNatureStage()) setPhase('worldmap'); },
        onSlimesChanged: (slimes) => handleSlimesChanged(slimes),
        onWorldImpact: (impact) => handleWorldImpact(impact),
      },
    );
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const demoSlot: CharacterSlotData = {
        slotIndex: 0,
        ownerId: 'guest',
        characterId: resolveCharacterId(undefined),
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
  }, [persistProgress, handleSlimesChanged, handleWorldImpact, setPhase]);

  /**
   * Loads the account's characters from the cloud. A failure is shown as a
   * visible, retryable error and NEVER rendered as four blank slots: in a
   * fresh browser profile that once hid an account's real characters.
   */
  const reloadSlots = useCallback(async (uid: string) => {
    setSlotsLoading(true);
    setSlotsLoadError(null);
    try {
      const loaded = await withTimeout(
        loadCharacterSlots(uid),
        15_000,
        'A busca dos personagens demorou demais.',
      );
      setSlots(loaded);
    } catch (error) {
      console.error('Could not load character slots:', error);
      setSlotsLoadError(characterSlotsLoadErrorMessage(error));
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  // Real Firebase Auth Listener
  useEffect(() => {
    const unsub = subscribeAuthChanges((fbUser) => {
      setUser(fbUser);
      engineRef.current?.setOnlineMode(Boolean(fbUser));
      engineRef.current?.setLocalUid(fbUser ? fbUser.uid : 'guest');

      if (fbUser) {
        setGuestMode(false);
        void reloadSlots(fbUser.uid);

        if (phaseRef.current === 'auth') {
          setPhase('characters');
        }
      }
    });
    return () => unsub();
  }, [setPhase, reloadSlots]);

  // Surface Vercel database health without blocking play: saves also live in
  // the local mirror and re-upload when the database answers again.
  useEffect(() => {
    const onDbStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ ok: boolean; message?: string }>).detail;
      setSaveError(detail.ok ? null : (detail.message || 'Banco da Vercel indisponível agora.'));
    };
    window.addEventListener('siliconage:db-status', onDbStatus);
    return () => window.removeEventListener('siliconage:db-status', onDbStatus);
  }, []);

  // Persona templates are read live from the Vercel database and rendered with the game's layered character atlas.
  useEffect(() => {
    if (!user) {
      setFirebasePersonas([]);
      return;
    }
    return subscribeFirebasePersonas(setFirebasePersonas);
  }, [user]);

  // Shared admin-authored assets are streamed to every signed-in player.
  useEffect(() => {
    if (!user) {
      engineRef.current?.applyWorldAssets([]);
      return;
    }
    return subscribeWorldConfig((config) => {
      engineRef.current?.applyWorldAssets(config.assets || []);
    });
  }, [user]);

  // FULL SHARED ONLINE WORLD SYNC (Players + Slimes + Global Monument + Live World Impact Feed!)
  useEffect(() => {
    if (!user || guestMode) {
      engineRef.current?.updateRemotePlayers([]);
      return;
    }

    // Presence identity is per browser session, so this subscription must stay
    // mounted while the user switches character slots.
    const unsubPresence = subscribeWorldPresence(user.uid, (remotes) => {
      engineRef.current?.updateRemotePlayers(remotes);
    });

    const unsubSlimes = subscribeWorldSlimes((slimes) => {
      engineRef.current?.applyRemoteSlimeStates(slimes);
    });

    const unsubGlobal = subscribeWorldGlobalState((globalState) => {
      engineRef.current?.applyWorldGlobalState(globalState);
    });

    const unsubEvents = subscribeWorldActionEvents((events) => {
      engineRef.current?.applyWorldFeedEvents(events);
    });

    const interval = window.setInterval(() => {
      // Heartbeat renews the lease ONLY in the world. Renewing from
      // character selection would keep a stale lease alive forever.
      if (!shouldPublishPresenceHeartbeat(phaseRef.current) || !engineRef.current) return;
      const slot = activeSlotRef.current;
      if (!slot) return;
      const snap = engineRef.current.getCurrentCharacterSnapshot();
      void publishWorldPresence(user.uid, resolveCharacterId(slot.characterId), {
        characterName: snap.characterName,
        region: snap.region,
        location: snap.location,
        x: snap.posX,
        y: snap.posY,
        z: snap.posZ,
        facingAngle: snap.facingAngle,
        animState: snap.animState,
        armorId: snap.appearance.armorId,
        weaponId: snap.appearance.weaponId,
        hairTone: snap.appearance.hairTone,
        eyeTone: snap.appearance.eyeTone,
      }).catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('já está em uso em outra sessão')) {
          if (!presenceConflictRef.current) {
            presenceConflictRef.current = true;
            window.alert('Esta sessão perdeu a posse do personagem. O personagem já está ativo em outra sessão; você voltou à seleção.');
          }
          setPhase('characters');
        } else {
          console.error('Could not publish player presence:', error);
        }
      });
    }, 1100);

    const onBeforeUnload = () => {
      const slot = activeSlotRef.current;
      if (slot?.characterId) void clearWorldPresence(user.uid, slot.characterId);
    };
    // pagehide is the reliable mobile/modern signal; beforeunload is kept as
    // a fallback. If neither completes, the 5s lease expiry frees the character.
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);

    return () => {
      unsubPresence();
      unsubSlimes();
      unsubGlobal();
      unsubEvents();
      clearInterval(interval);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
      const slot = activeSlotRef.current;
      if (slot?.characterId) void clearWorldPresence(user.uid, slot.characterId);
    };
  }, [user, guestMode]);

  const publishJoinArrival = (slot: CharacterSlotData) => {
    if (!user || guestMode) return;
    void publishWorldActionEvent(user.uid, {
      actorName: slot.name,
      kind: 'player_join',
      region: slot.region,
      location: 'overworld',
      x: slot.posX,
      z: slot.posZ,
      message: `${slot.name} entrou no mundo (${REGIONS[slot.region].name})!`,
      accentHex: '#38bdf8',
    }).catch((error) => console.error('Could not publish join event:', error));
  };

  const handlePlayFromTitle = () => {
    if (user || guestMode) {
      if (guestMode && !user) setSlots(loadLocalSlots());
      setPhase('characters');
    } else {
      setPhase('auth');
    }
  };

  const handleContinueGuest = async () => {
    // Anonymous Auth gives each guest a real UID for the Vercel database.
    // If that provider is disabled, fall back to a purely local guest so the
    // game still opens instead of dead-ending on an auth error.
    try {
      await signInAsGuest();
    } catch (error) {
      console.warn('Anonymous guest unavailable, continuing as local guest:', error);
      setGuestMode(true);
      setSlots(loadLocalSlots());
      setPhase('characters');
    }
  };

  const handleCreateCharacter = async (
    slotIndex: number,
    name: string,
    hairTone: HairTone,
    eyeTone: EyeTone,
    armorId: ArmorId = 'none',
    weaponId: HeldItemId = 'gothic_sword',
    alpha?: AlphaCreationChoices,
  ) => {
    // Alpha 1.0: nasce infantil na escola; especialização define itens iniciais
    // (mapeados para os ids atuais até o inventário Alpha entrar no save).
    if (alpha) {
      weaponId = alpha.school === 'magos' ? 'silicon_staff' : alpha.school === 'ladinos' ? 'silicon_blade' : 'gothic_sword';
      armorId = alpha.school === 'guerreiros' ? 'gothic_plate' : 'none';
    }
    const newSlot: CharacterSlotData = {
      slotIndex,
      ownerId: user ? user.uid : 'guest',
      characterId: resolveCharacterId(undefined),
      name,
      hairTone,
      eyeTone,
      region: 'meadow',
      armorId,
      weaponId,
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
    if (alpha) {
      try {
        localStorage.setItem(`siliconage.alpha1.profile.${newSlot.characterId}`,
          JSON.stringify({ ...alpha, ageStage: 'infantil', bornAtSchool: true }));
      } catch { /* sem storage */ }
    }

    if (user && !guestMode) {
      await saveCharacterSlot(user.uid, newSlot, true);
    } else {
      saveLocalSlots(nextSlots);
    }

    if (isEmptyNatureStage()) {
      // Jogar = campo plano de natureza. Sem mapa/veículo neste estágio.
      await handleContinueCharacter(newSlot);
    } else {
      setPhase('worldmap');
    }
  };

  const handleContinueCharacter = async (rawSlot: CharacterSlotData) => {
    const slot: CharacterSlotData = { ...rawSlot, characterId: resolveCharacterId(rawSlot.characterId) };
    const previousSlot = activeSlotRef.current;
    if (
      user && !guestMode && previousSlot &&
      previousSlot.slotIndex !== slot.slotIndex
    ) {
      if (previousSlot.characterId) await clearWorldPresence(user.uid, previousSlot.characterId);
    }
    if (enteringWorld) return;
    if (user && !guestMode) {
      if (!(await claimPresenceOrReport(user.uid, slot, 'overworld'))) return;
    }
    presenceConflictRef.current = false;
    setActiveSlot(slot);
    engineRef.current?.loadCharacterIntoWorld(slot, false);
    publishJoinArrival(slot);
  };

  const handleOpenMapForSlot = (slot: CharacterSlotData) => {
    if (isEmptyNatureStage()) {
      void handleContinueCharacter(slot);
      return;
    }
    setActiveSlot({ ...slot, characterId: resolveCharacterId(slot.characterId) });
    setPhase('worldmap');
  };

  const handleDeleteSlot = async (slotIndex: number) => {
    const target = slots[slotIndex];
    const nextSlots = [...slots];
    nextSlots[slotIndex] = null;
    setSlots(nextSlots);
    if (activeSlot?.slotIndex === slotIndex) {
      setActiveSlot(null);
    }
    if (user && !guestMode) {
      // deleteCharacterSlot awaits this session's presence release first.
      await deleteCharacterSlot(user.uid, slotIndex, target?.characterId);
    } else {
      saveLocalSlots(nextSlots);
    }
  };

  const handleEmbarkRegion = async (regionId: RegionId) => {
    const base = activeSlot;
    if (!base) return;
    const reg = REGIONS[regionId];
    const updated: CharacterSlotData = {
      ...base,
      characterId: resolveCharacterId(base.characterId),
      region: regionId,
      posX: reg.spawnX,
      posY: 0,
      posZ: reg.spawnZ,
    };
    if (enteringWorld) return;
    if (user && !guestMode) {
      if (!(await claimPresenceOrReport(user.uid, updated, 'overworld'))) return;
    }
    presenceConflictRef.current = false;
    setActiveSlot(updated);
    const nextSlots = [...slots];
    nextSlots[updated.slotIndex] = updated;
    setSlots(nextSlots);

    if (user && !guestMode) {
      void saveCharacterSlot(user.uid, updated, false).catch(reportSaveError);
    } else {
      saveLocalSlots(nextSlots);
    }

    engineRef.current?.loadCharacterIntoWorld(updated, true);
    publishJoinArrival(updated);
  };

  const handleSetEquipment = (armorId: ArmorId, weaponId: HeldItemId) => {
    engineRef.current?.setEquipment(armorId, weaponId);
  };

  const handleSetCameraMode = (mode: CameraMode) => {
    engineRef.current?.setCameraMode(mode);
  };

  const handleChangeSensitivity = (val: number) => {
    setMouseSensitivity(val);
    engineRef.current?.setMouseSensitivity(val);
  };

  // Leaving a persona releases its Vercel presence lease before showing character selection.
  const handleLeavePersona = async (destination: 'characters' | 'title' = 'characters') => {
    const slot = activeSlotRef.current;
    if (user && slot && !guestMode) {
      if (slot.characterId) await clearWorldPresence(user.uid, slot.characterId);
    }
    setActiveSlot(null);
    setPhase(destination);
  };

  const handleSignOut = async () => {
    const slot = activeSlotRef.current;
    if (user && slot?.characterId) await clearWorldPresence(user.uid, slot.characterId);
    if (user) await signOutAccount().catch(() => {});
    setUser(null);
    setGuestMode(false);
    setActiveSlot(null);
    setSlots([null, null, null, null]);
    setOptionsOpen(false);
    setPhase('title');
  };

  const isAdmin = Boolean(user?.emailVerified && user.email?.toLowerCase() === 'o.otavio.dias.leite@gmail.com');

  const accountLabel = user
    ? user.isAnonymous ? 'Visitante (Online)' : user.displayName || user.email || 'Jogador Online'
    : guestMode
      ? 'Visitante (Local)'
      : null;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />
      {entryError && (
        <div
          role="alert"
          className="fixed bottom-24 left-1/2 z-50 flex w-[min(92vw,34rem)] -translate-x-1/2 items-start gap-3 rounded-2xl border border-red-500/60 bg-red-950/95 px-4 py-3 text-left text-[13px] font-semibold leading-snug text-red-100 shadow-2xl"
        >
          <span className="flex-1">{entryError}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setEntryError(null)}
            className="shrink-0 cursor-pointer rounded-lg bg-red-900/80 px-2 py-0.5 text-sm font-extrabold text-red-100 hover:bg-red-800"
          >
            ×
          </button>
        </div>
      )}
      {saveError && (
        <div
          role="alert"
          className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded bg-red-950/90 px-4 py-2 text-xs font-bold text-red-100 shadow"
        >
          {saveError}
        </div>
      )}

      <LandscapeGate />
      {phase === 'title' && (
        <TitleScreen
          onPlay={handlePlayFromTitle}
          onOpenOptions={() => setOptionsOpen(true)}
          onExit={() => setPhase('exited')}
          accountLabel={accountLabel}
          isAdmin={isAdmin}
          onOpenAdmin={() => setAdminOpen(true)}
        />
      )}

      {phase === 'auth' && (
        <AuthModal
          onBack={() => setPhase('title')}
          onContinueGuest={handleContinueGuest}
        />
      )}

      {phase === 'characters' && (
        <CharacterSelectScreen
          slots={slots}
          personas={firebasePersonas}
          loading={slotsLoading}
          loadError={slotsLoadError}
          onRetryLoadSlots={() => { if (user) void reloadSlots(user.uid); }}
          accountLabel={accountLabel || 'Visitante'}
          isOnline={Boolean(user && !guestMode)}
          onBack={() => setPhase('title')}
          enteringWorld={enteringWorld}
          onContinueCharacter={handleContinueCharacter}
          onCreateCharacter={handleCreateCharacter}
          onOpenWorldMapForSlot={handleOpenMapForSlot}
          onDeleteSlot={handleDeleteSlot}
        />
      )}

      {phase === 'worldmap' && activeSlot && (
        <WorldMapScreen
          enteringWorld={enteringWorld}
          characterName={activeSlot.name}
          currentRegion={activeSlot.region}
          onBack={() => { void handleLeavePersona('characters'); }}
          onEmbarkRegion={handleEmbarkRegion}
        />
      )}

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
            onInteractNearby={() => engineRef.current?.interactNearby()}
            onOpenWorldMap={() => setPhase('worldmap')}
            onTogglePause={() => engineRef.current?.togglePause()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onRequestMouseLock={() => engineRef.current?.requestMouseLock()}
            onTouchMove={(x, z, s) => engineRef.current?.setTouchMove(x, z, s)}
            onTouchJump={(p) => engineRef.current?.triggerTouchJump(p)}
            onTouchDash={() => engineRef.current?.triggerTouchDash()}
            onTouchAttack={() => engineRef.current?.triggerTouchAttack()}
            onEatMeat={() => engineRef.current?.eatMeatFromPocket()}
          />
          {/* Federação continua rodando; o chip sai da tela no campo vazio. */}
          <div className={isEmptyNatureStage() ? 'hidden' : undefined}>
            <FederationBadge region={hud.region} characterId={activeSlot?.characterId ?? null}
              characterName={hud.characterName} x={hud.playerX} z={hud.playerZ} />
          </div>
          <WorldChat
            uid={user && !guestMode ? user.uid : null}
            characterId={activeSlot?.characterId ?? null}
            characterName={hud.characterName}
            region={hud.region}
            regionLabel={REGIONS[hud.region].name}
          />
          <NpcDialogueModal
            npcId={hud.activeNpcId}
            gold={hud.gold}
            hp={hud.hp}
            maxHp={hud.maxHp}
            ownedItems={hud.ownedItems}
            ownedArmor={hud.ownedArmor}
            equippedItem={hud.weaponId}
            quest={hud.quest}
            isOnlineMode={hud.isOnlineMode}
            onClose={() => engineRef.current?.closeNpcDialogue()}
            onBuyOrEquipItem={(itemId) => engineRef.current?.buyOrEquipItem(itemId)}
            onBuyArmor={() => engineRef.current?.buyOrToggleArmor()}
            onDrinkTavernMead={() => engineRef.current?.drinkTavernMead()}
            onPayTavernWorldRound={() => engineRef.current?.payTavernWorldRound()}
            onAcceptOrClaimQuest={() => engineRef.current?.acceptOrClaimQuest()}
            ownedSaddle={hud.ownedSaddle}
            onBuySaddle={() => engineRef.current?.buySaddle()}
            onClaimInnateQuest={(npcId) => engineRef.current?.claimInnateQuest(npcId)}
            onOpenWorldMap={() => setPhase('worldmap')}
          />
        </>
      )}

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
              {hud.characterName} · {hud.locationLabel}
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
                onClick={() => { void handleLeavePersona('characters'); }}
                className="ink-button cursor-pointer py-2.5 rounded text-xs font-bold uppercase text-stone-300"
              >
                Trocar Personagem
              </button>
              <button
                type="button"
                onClick={() => { void handleLeavePersona('title'); }}
                className="ink-button cursor-pointer py-2.5 rounded text-xs font-bold uppercase text-red-300"
              >
                Menu Inicial
              </button>
            </div>
          </div>
        </div>
      )}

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

      {adminOpen && isAdmin && <AdminPanel onClose={() => setAdminOpen(false)} />}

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
