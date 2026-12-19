import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';

/** Fase 3: jogo somente horizontal em mobile/tablet (toque). */
export function LandscapeGate() {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      setPortrait(coarse && window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);
  if (!portrait) return null;
  return (
    <div className="sa-backdrop fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 text-center p-8" role="alert">
      <RotateCcw className="sa-bob w-14 h-14 text-red-500" />
      <h2 className="text-2xl font-extrabold text-white uppercase tracking-wider">Gire o aparelho</h2>
      <p className="text-sm text-stone-300 max-w-xs">
        O Silicon Age Alpha 1.0 joga somente na horizontal (paisagem), para o joystick, o chat e o mundo caberem na tela.
      </p>
      <button
        type="button"
        className="ink-cta cursor-pointer px-5 py-3 rounded-2xl font-extrabold text-white uppercase text-sm"
        onClick={() => {
          const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
          void el.requestFullscreen?.().then(() =>
            (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'),
          ).catch(() => undefined);
        }}
      >
        Tela cheia horizontal
      </button>
    </div>
  );
}
