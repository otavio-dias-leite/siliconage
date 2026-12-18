import { useEffect, useRef, useState } from 'react';
import { Hud } from './components/Hud';
import { TitleScreen } from './components/TitleScreen';
import { ChibiFieldEngine } from './game/Engine';
import type { CameraPreset, HudState } from './game/types';

const INITIAL_HUD: HudState = {
  phase: 'title',
  zoneName: 'Campo Aberto',
  animState: 'idle',
  direction: 'S',
  cameraPreset: 'standard',
  muted: false,
  dashReadyPct: 100,
  playerX: 0,
  playerZ: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ChibiFieldEngine | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new ChibiFieldEngine(mount, (nextHud) => {
      setHud(nextHud);
    });
    engineRef.current = engine;

    // Support ?autostart=1 for instant gameplay testing
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden">
      {/* Isolated WebGL canvas host — never re-mounted on React HUD state updates */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {hud.phase === 'title' && (
        <TitleScreen onStart={() => engineRef.current?.startGame()} />
      )}

      {hud.phase !== 'title' && (
        <Hud
          hud={hud}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onResetPosition={() => engineRef.current?.resetPosition()}
          onReturnToTitle={() => engineRef.current?.returnToTitle()}
          onSetCameraPreset={(p: CameraPreset) => engineRef.current?.applyCameraPreset(p)}
          onRotateCamera={(d) => engineRef.current?.rotateCameraStep(d)}
          onTouchMove={(x, z, sprint) => engineRef.current?.setTouchMove(x, z, sprint)}
          onTouchJump={(pressed) => engineRef.current?.triggerTouchJump(pressed)}
          onTouchDash={() => engineRef.current?.triggerTouchDash()}
          onTouchAttack={() => engineRef.current?.triggerTouchAttack()}
        />
      )}
    </main>
  );
}
