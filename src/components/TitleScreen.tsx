import { LogOut, Play, Settings, Shield } from 'lucide-react';

interface TitleScreenProps {
  onPlay: () => void;
  onOpenOptions: () => void;
  onExit: () => void;
  accountLabel: string | null;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

export function TitleScreen({
  onPlay,
  onOpenOptions,
  onExit,
  accountLabel,
  isAdmin = false,
  onOpenAdmin,
}: TitleScreenProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 pointer-events-none select-none"
      data-testid="title-screen"
    >
      {/* Top Bar: Subtle account indicator if signed in */}
      <div className="flex items-start justify-between">
        <div className="ink-panel px-3 py-1.5 rounded text-xs tracking-wider uppercase text-amber-200 font-bold">
          SILICON AGE · ALPHA 1.0 · SURVIVAL RPG ONLINE
        </div>
        {accountLabel && (
          <div className="ink-panel px-3 py-1.5 rounded text-xs text-stone-200">
            Conta: <span className="text-emerald-300 font-bold">{accountLabel}</span>
          </div>
        )}
      </div>

      {/* Left-aligned main title & 3 requested primary actions: Jogar, Opções, Sair */}
      <div className="my-auto max-w-md pointer-events-auto">
        <h1 className="ink-outline-text text-5xl sm:text-6xl font-extrabold tracking-tight text-white leading-none">
          SILICON AGE
        </h1>
        <p className="mt-3 inline-block rounded bg-stone-950/65 px-3 py-1.5 border border-white/15 backdrop-blur-xs text-sm sm:text-base font-semibold text-stone-100">
          Mundo aberto online em 2.5D · Pradaria, Magma, Vento e Mar Infinito
        </p>

        <nav
          aria-label="Menu Principal"
          className="mt-8 flex flex-col gap-3 w-full max-w-xs"
        >
          <button
            type="button"
            data-start="true"
            onClick={onPlay}
            className="ink-cta cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3.5 rounded text-base font-extrabold tracking-wider uppercase text-white"
          >
            <Play className="w-5 h-5 fill-current" />
            Jogar
          </button>

          {isAdmin && <button type="button" onClick={onOpenAdmin} className="ink-button cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3 rounded text-sm font-bold tracking-wider uppercase text-red-200 border border-red-700/60"><Shield className="w-4 h-4" /> Admin / World Editor</button>}
          <button
            type="button"
            onClick={onOpenOptions}
            className="ink-button cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3 rounded text-sm font-bold tracking-wider uppercase text-stone-100"
          >
            <Settings className="w-4 h-4" />
            Opções
          </button>

          <div className="grid grid-cols-3 gap-2" aria-label="Downloads Alpha 1.0">
            {[
              ['APK Android', 'https://github.com/otavio-dias-leite/siliconage/releases/latest/download/silicon-age-alpha.apk'],
              ['.EXE Windows', 'https://github.com/otavio-dias-leite/siliconage/releases/latest/download/silicon-age-alpha.exe'],
              ['.DEB Linux', 'https://github.com/otavio-dias-leite/siliconage/releases/latest/download/silicon-age-alpha.deb'],
            ].map(([label, href]) => (
              <a key={label} href={href}
                className="ink-button flex items-center justify-center px-2 py-2.5 rounded text-[11px] font-extrabold tracking-wide uppercase text-red-200 text-center">
                Baixar {label}
              </a>
            ))}
          </div>
          <button
            type="button"
            onClick={onExit}
            className="ink-button cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3 rounded text-sm font-bold tracking-wider uppercase text-stone-300 hover:text-red-300"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </nav>
      </div>

      {/* Clean footer hint */}
      <div className="flex items-center justify-between text-xs text-white font-semibold drop-shadow-[0_1px_2px_rgba(16,14,20,0.9)]">
        <span>WASD Mover · Scroll Zoom (1ª / 3ª / Tática) · Clique Trava Mouse</span>
        <span className="hidden sm:inline">Vercel Database · Federado</span>
      </div>
    </div>
  );
}
