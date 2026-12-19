import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { FirstPersonWeaponOverlay } from './components/FirstPersonWeaponOverlay';
import { Hud } from './components/Hud';
import { NpcDialogueModal } from './components/NpcDialogueModal';
import { OptionsModal } from './components/OptionsModal';
import { TitleScreen } from './components/TitleScreen';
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
import { subscribeFirebasePersonas, type FirebasePersonaPreset } from './game/FirebasePersonas';
import { REGIONS } from './game/WorldRegions';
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
  const [activeSlot, setActiveSlot] = useState<CharacterSlotData | null>(null);
  const [firebasePersonas, setFirebasePersonas] = useState<FirebasePersonaPreset[]>([]);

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
      void publishWorldPresence(userRef.current.uid, slot.slotIndex, {
        characterName: snapshot.characterName,
        region: snapshot.region,
        location: snapshot.location,
        x: snapshot.posX,
        y: snapshot.posY,
        z: snapshot.posZ,
        facingAngle: snapshot.facingAngle,
        animState: snapshot.animState,
        armorId: snapshot.appearance.armorId,
        weaponId: snapshot.appearance.weaponId,
        hairTone: snapshot.appearance.hairTone,
        eyeTone: snapshot.appearance.eyeTone,
      }).catch(() => {});
    } else {
      saveLocalSlots(nextSlots);
    }
  }, []);

  const handleSlimesChanged = useCallback((changedSlimes: WorldSlimeSyncState[]) => {
    const fbUser = userRef.current;
    if (!fbUser || guestRef.current) return;
    const charName = activeSlotRef.current?.name || 'Viajante';
    for (const s of changedSlimes) {
      void publishWorldSlimeState(fbUser.uid, charName, s).catch(() => {});
    }
  }, []);

  const handleWorldImpact = useCallback((impact: WorldImpactPayload) => {
    const fbUser = userRef.current;
    if (!fbUser || guestRef.current) return;
    const charName = activeSlotRef.current?.name || 'Viajante';
    if (impact.nextGlobal) {
      void publishWorldGlobalState(fbUser.uid, charName, impact.nextGlobal).catch(() => {});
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
    }).catch(() => {});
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
        onOpenWorldMap: () => setPhase('worldmap'),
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

  // Real Firebase Auth Listener
  useEffect(() => {
    const unsub = subscribeAuthChanges((fbUser) => {
      setUser(fbUser);
      engineRef.current?.setOnlineMode(Boolean(fbUser));
      engineRef.current?.setLocalUid(fbUser ? fbUser.uid : 'guest');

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

        if (phaseRef.current === 'auth') {
          setPhase('characters');
        }
      }
    });
    return () => unsub();
  }, [setPhase]);

  // Persona templates are read live from the existing Firestore collection and rendered with the game's layered character atlas.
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
      if (phaseRef.current !== 'playing' || !engineRef.current) return;
      const slot = activeSlotRef.current;
      if (!slot) return;
      const snap = engineRef.current.getCurrentCharacterSnapshot();
      void publishWorldPresence(user.uid, slot.slotIndex, {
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
        if (message.includes('já está conectado')) {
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
      if (slot) void clearWorldPresence(user.uid, slot.slotIndex);
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      unsubPresence();
      unsubSlimes();
      unsubGlobal();
      unsubEvents();
      clearInterval(interval);
      window.removeEventListener('beforeunload', onBeforeUnload);
      const slot = activeSlotRef.current;
      if (slot) void clearWorldPresence(user.uid, slot.slotIndex);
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
    }).catch(() => {});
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
    // Firebase Anonymous Auth gives each guest a real UID, so guests participate
    // in the same Firestore presence/world subscriptions as registered players.
    await signInAsGuest();
  };

  const handleCreateCharacter = async (
    slotIndex: number,
    name: string,
    hairTone: HairTone,
    eyeTone: EyeTone,
    armorId: ArmorId = 'none',
    weaponId: HeldItemId = 'gothic_sword',
  ) => {
    const newSlot: CharacterSlotData = {
      slotIndex,
      ownerId: user ? user.uid : 'guest',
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

    if (user && !guestMode) {
      await saveCharacterSlot(user.uid, newSlot, true);
    } else {
      saveLocalSlots(nextSlots);
    }

    setPhase('worldmap');
  };

  const handleContinueCharacter = async (slot: CharacterSlotData) => {
    const previousSlot = activeSlotRef.current;
    if (
      user && !guestMode && previousSlot &&
      previousSlot.slotIndex !== slot.slotIndex
    ) {
      await clearWorldPresence(user.uid, previousSlot.slotIndex);
    }
    if (user && !guestMode) {
      try {
        await publishWorldPresence(user.uid, slot.slotIndex, {
          characterName: slot.name, region: slot.region, location: 'overworld',
          x: slot.posX, y: slot.posY, z: slot.posZ, facingAngle: 0, animState: 'idle',
          armorId: slot.armorId, weaponId: slot.weaponId,
          hairTone: slot.hairTone, eyeTone: slot.eyeTone,
        });
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Não foi possível conectar este personagem.');
        return;
      }
    }
    presenceConflictRef.current = false;
    setActiveSlot(slot);
    engineRef.current?.loadCharacterIntoWorld(slot, false);
    publishJoinArrival(slot);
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
      if (user && !guestMode) void clearWorldPresence(user.uid, slotIndex);
      setActiveSlot(null);
    }
    if (user && !guestMode) {
      await deleteCharacterSlot(user.uid, slotIndex);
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
      region: regionId,
      posX: reg.spawnX,
      posY: 0,
      posZ: reg.spawnZ,
    };
    if (user && !guestMode) {
      try {
        await publishWorldPresence(user.uid, updated.slotIndex, {
          characterName: updated.name, region: updated.region, location: 'overworld',
          x: updated.posX, y: updated.posY, z: updated.posZ, facingAngle: 0, animState: 'idle',
          armorId: updated.armorId, weaponId: updated.weaponId,
          hairTone: updated.hairTone, eyeTone: updated.eyeTone,
        });
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Não foi possível conectar este personagem.');
        return;
      }
    }
    presenceConflictRef.current = false;
    setActiveSlot(updated);
    const nextSlots = [...slots];
    nextSlots[updated.slotIndex] = updated;
    setSlots(nextSlots);

    if (user && !guestMode) {
      void saveCharacterSlot(user.uid, updated, false).catch(() => {});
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

  // Leaving a persona releases its Firestore lease before showing character selection.
  const handleLeavePersona = async (destination: 'characters' | 'title' = 'characters') => {
    const slot = activeSlotRef.current;
    if (user && slot && !guestMode) {
      await clearWorldPresence(user.uid, slot.slotIndex);
    }
    setActiveSlot(null);
    setPhase(destination);
  };

  const handleSignOut = async () => {
    const slot = activeSlotRef.current;
    if (user && slot) await clearWorldPresence(user.uid, slot.slotIndex);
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
          accountLabel={accountLabel || 'Visitante'}
          isOnline={Boolean(user && !guestMode)}
          onBack={() => setPhase('title')}
          onContinueCharacter={handleContinueCharacter}
          onCreateCharacter={handleCreateCharacter}
          onOpenWorldMapForSlot={handleOpenMapForSlot}
          onDeleteSlot={handleDeleteSlot}
        />
      )}

      {phase === 'worldmap' && activeSlot && (
        <WorldMapScreen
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
