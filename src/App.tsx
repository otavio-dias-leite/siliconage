import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { SiliconAgeEngine } from './game/Engine';
import type { HudSnapshot, SaveGameData } from './game/types';
import {
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuth,
  completeGoogleRedirect,
  getGoogleAuthErrorMessage,
} from './game/FirebaseService';
import { loadAllSaves } from './game/SaveSystem';
import { TitleScreen } from './components/TitleScreen';
import { ParentSelection } from './components/ParentSelection';
import type { CharacterHeritage } from './game/types';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import {
  AtlasModal,
  DialogueOverlay,
  DownloadsModal,
  GameOverModal,
  InventoryModal,
  PauseModal,
} from './components/RpgModals';
import { ErrorBoundary } from './components/ErrorBoundary';

function SiliconAgeShell() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SiliconAgeEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [saves, setSaves] = useState<SaveGameData[]>([]);
  const [choosingParents, setChoosingParents] = useState(false);

  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [musicVol, setMusicVol] = useState(0.55);
  const [sfxVol, setSfxVol] = useState(0.72);

  // Mount Three.js WebGL Engine strictly ONCE — React HUD state never tears down the canvas
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SiliconAgeEngine(mount, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        engine.resize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    ro.observe(mount);

    // Support ?autostart=1 for instant testing & direct web launch
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setChoosingParents(true);
    }

    return () => {
      ro.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Subscribe to Firebase Google Auth + Load IndexedDB & Cloud Saves
  useEffect(() => {
    void completeGoogleRedirect().catch((error) => setAuthError(getGoogleAuthErrorMessage(error)));
    const refreshSaves = async () => {
      const list = await loadAllSaves();
      setSaves(list);
    };
    void refreshSaves();

    const unsub = subscribeToAuth((u) => {
      setUser(u);
      void refreshSaves();
    });
    return unsub;
  }, []);

  // Sync overlay open state with input lock
  useEffect(() => {
    engineRef.current?.setUiOverlayOpen(inventoryOpen || atlasOpen || downloadsOpen);
  }, [inventoryOpen, atlasOpen, downloadsOpen]);

  // Global Keyboard Shell Shortcuts (Enter/Space on Title, Esc/P Pause, I Inventory, J Atlas, M Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || !hud) return;

      if (hud.screen === 'title' && !atlasOpen && !downloadsOpen) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          setChoosingParents(true);
          return;
        }
      }

      if (e.code === 'Escape' || (e.code === 'KeyP' && hud.screen !== 'title')) {
        if (inventoryOpen) {
          setInventoryOpen(false);
        } else if (atlasOpen) {
          setAtlasOpen(false);
        } else if (downloadsOpen) {
          setDownloadsOpen(false);
        } else if (hud.screen === 'playing') {
          engine.setPaused(true);
        } else if (hud.screen === 'paused') {
          engine.setPaused(false);
        }
        return;
      }

      if (hud.screen === 'playing' && !hud.activeDialogue) {
        if (e.code === 'KeyI') {
          setAtlasOpen(false);
          setInventoryOpen((v) => !v);
        } else if (e.code === 'KeyJ') {
          setInventoryOpen(false);
          setAtlasOpen((v) => !v);
        } else if (e.code === 'KeyM') {
          engine.audio.toggleMute();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud, inventoryOpen, atlasOpen, downloadsOpen]);

  const handleSignInGoogle = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogleAccount();
      const list = await loadAllSaves();
      setSaves(list);
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setAuthError(getGoogleAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    const list = await loadAllSaves();
    setSaves(list);
  };

  const handleQuickSave = async () => {
    if (!engineRef.current) return;
    await engineRef.current.triggerManualSave();
    const list = await loadAllSaves();
    setSaves(list);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#09060e]">
      {/* Isolated WebGL 3D Viewport Container */}
      <div
        ref={canvasMountRef}
        data-testid="silicon-age-canvas"
        className="fixed inset-0 w-full h-full z-0"
      />

      {/* Title Screen */}
      {hud && hud.screen === 'title' && (
        <TitleScreen
          user={user}
          authBusy={authBusy}
          authError={authError}
          saves={saves}
          onStartNew={() => {
            setAtlasOpen(false);
            setDownloadsOpen(false);
            setChoosingParents(true);
          }}
          onContinue={(save) => {
            setAtlasOpen(false);
            setDownloadsOpen(false);
            engineRef.current?.loadSave(save);
          }}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onOpenDownloads={() => setDownloadsOpen(true)}
          onOpenAtlas={() => setAtlasOpen(true)}
        />
      )}

      {choosingParents && hud?.screen === 'title' && <ParentSelection onBack={() => setChoosingParents(false)} onBegin={(heritage: CharacterHeritage) => { setChoosingParents(false); engineRef.current?.startNewGame(heritage); }} />}

      {/* Active Gameplay HUD */}
      {hud && (hud.screen === 'playing' || hud.screen === 'paused') && (
        <>
          <GameHud
            hud={hud}
            onUseItem={(slot) => engineRef.current?.useQuickItem(slot)}
            onCastAbility={(slot) => engineRef.current?.triggerAbilitySlot(slot)}
            onToggleMute={() => engineRef.current?.audio.toggleMute()}
            onOpenInventory={() => {
              setAtlasOpen(false);
              setInventoryOpen((v) => !v);
            }}
            onOpenAtlas={() => {
              setInventoryOpen(false);
              setAtlasOpen((v) => !v);
            }}
            onOpenPause={() => engineRef.current?.setPaused(hud.screen !== 'paused')}
            onQuickSave={handleQuickSave}
            onToggleDragon={() => engineRef.current?.toggleDragonMount()}
            onInteractClick={() => engineRef.current?.input.triggerVirtualAction('interact')}
          />

          {hud.screen === 'playing' && !hud.activeDialogue && !inventoryOpen && !atlasOpen && (
            <MobileControls
              hud={hud}
              onJoystickMove={(x, y) => engineRef.current?.input.setVirtualJoystick(x, y)}
              onAction={(act) => engineRef.current?.input.triggerVirtualAction(act)}
              onBlockChange={(b) => engineRef.current?.input.setVirtualBlock(b)}
              onCastAbility={(slot) => engineRef.current?.triggerAbilitySlot(slot)}
              onUseItem={(slot) => engineRef.current?.useQuickItem(slot)}
            />
          )}
        </>
      )}

      {/* NPC Dialogue Overlay */}
      {hud && hud.screen === 'playing' && hud.activeDialogue && (
        <DialogueOverlay
          dialogue={hud.activeDialogue}
          onSelectChoice={(choice) => engineRef.current?.selectDialogueChoice(choice)}
        />
      )}

      {/* Inventory & 6 Silicon Magic Grimoire Modal */}
      {hud && inventoryOpen && (
        <InventoryModal
          hud={hud}
          onClose={() => setInventoryOpen(false)}
          onEquipOrUse={(id) => engineRef.current?.equipItem(id)}
          onAssignAbility={(slot, abId) => engineRef.current?.assignAbilitySlot(slot, abId)}
        />
      )}

      {/* 6 Regions World Atlas & Fast Travel Modal */}
      {atlasOpen && (
        <AtlasModal
          inGame={hud?.screen === 'playing' || hud?.screen === 'paused'}
          secretFound={Boolean(hud?.secretFound)}
          onClose={() => setAtlasOpen(false)}
          onFastTravel={(zone) => engineRef.current?.fastTravelTo(zone)}
        />
      )}

      {/* Pause & Super-DJ Audio Modal */}
      {hud && hud.screen === 'paused' && (
        <PauseModal
          hud={hud}
          musicVol={musicVol}
          sfxVol={sfxVol}
          onMusicVolChange={(v) => {
            setMusicVol(v);
            engineRef.current?.audio.setVolumes(v, sfxVol);
          }}
          onSfxVolChange={(v) => {
            setSfxVol(v);
            engineRef.current?.audio.setVolumes(musicVol, v);
          }}
          onResume={() => engineRef.current?.setPaused(false)}
          onSave={handleQuickSave}
          onReturnTitle={() => {
            setInventoryOpen(false);
            setAtlasOpen(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {/* Multi-Platform Downloads Modal */}
      {downloadsOpen && <DownloadsModal onClose={() => setDownloadsOpen(false)} />}

      {/* Victory / Defeat Modal */}
      {hud && hud.screen === 'gameover' && (
        <GameOverModal
          hud={hud}
          onRestart={() => engineRef.current?.startNewGame()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SiliconAgeShell />
    </ErrorBoundary>
  );
}
