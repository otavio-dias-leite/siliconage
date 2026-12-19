import { LogOut, Play, Settings, Shield } from 'lucide-react';
import { AlphaSprite } from './SpriteArt';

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
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 pointer-events-none select-none overflow-hidden"
      data-testid="title-screen"
    >
      {/* Véu de leitura: escurece as bordas sem esconder a praça/farol */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(10,7,14,0.62),transparent_55%),linear-gradient(0deg,rgba(10,7,14,0.5),transparent_32%)]"
      />
      {/* Top Bar: Subtle account indicator if signed in */}
      <div className="flex items-start justify-between">
        <div className="ink-panel relative px-3.5 py-2 rounded-xl text-xs tracking-wider uppercase text-amber-200 font-extrabold">
          Silicon Age · Alpha 1.0 · Survival RPG Online
        </div>
        {accountLabel && (
          <div className="ink-panel relative flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs text-stone-200">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
            Conta: <span className="text-emerald-300 font-bold">{accountLabel}</span>
          </div>
        )}
      </div>

      {/* Left-aligned main title & 3 requested primary actions: Jogar, Opções, Sair */}
      <div className="relative my-auto max-w-md pointer-events-auto">
        <h1 className="ink-outline-text sa-fade-up text-5xl sm:text-7xl font-extrabold tracking-tight text-white leading-none">
          SILICON <span className="text-red-500">AGE</span>
        </h1>
        <p className="sa-fade-up mt-4 inline-block rounded-xl bg-stone-950/70 px-3.5 py-2 border-2 border-stone-800 text-sm sm:text-base font-semibold text-stone-100" style={{ animationDelay: '90ms' }}>
          Mundo aberto online em 2.5D · Pradaria, Magma, Vento e Mar Infinito
        </p>

        {/* Decoração chibi dark fantasy (arte nova do manifesto) */}
        <div className="sa-fade-up mt-5 flex items-end gap-1" style={{ animationDelay: '180ms' }} aria-hidden="true">
          <AlphaSprite assetKey="schools.guerreiro" size={86} className="sa-bob" />
          <AlphaSprite assetKey="creatures.slime" size={62} className="sa-bob" />
          <AlphaSprite assetKey="schools.mago" size={86} className="sa-bob" />
          <AlphaSprite assetKey="creatures.dragao_bebe" size={66} className="sa-bob" />
          <AlphaSprite assetKey="schools.ladino" size={86} className="sa-bob" />
          <AlphaSprite assetKey="equipables.espada_fogo" size={58} className="sa-bob hidden sm:inline-block" />
        </div>

        <nav
          aria-label="Menu Principal"
          className="sa-fade-up mt-6 flex flex-col gap-3 w-full max-w-xs" style={{ animationDelay: '260ms' }}
        >
          <button
            type="button"
            data-start="true"
            onClick={onPlay}
            className="ink-cta cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl text-base font-extrabold tracking-wider uppercase text-white"
          >
            <Play className="w-5 h-5 fill-current" />
            Jogar
          </button>

          {isAdmin && <button type="button" onClick={onOpenAdmin} className="ink-button cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl text-sm font-bold tracking-wider uppercase text-red-200 border border-red-700/60"><Shield className="w-4 h-4" /> Admin / World Editor</button>}
          <button
            type="button"
            onClick={onOpenOptions}
            className="ink-button cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl text-sm font-bold tracking-wider uppercase text-stone-100"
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
              <a key={label} href={href} title={`Baixar Silicon Age Alpha para ${label}`}
                className="ink-button flex items-center justify-center px-2 py-2.5 rounded-xl text-[11px] font-extrabold tracking-wide uppercase text-red-200 text-center">
                Baixar {label}
              </a>
            ))}
          </div>
          <button
            type="button"
            onClick={onExit}
            className="ink-button cursor-pointer flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl text-sm font-bold tracking-wider uppercase text-stone-300 hover:text-red-300"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </nav>
      </div>

      {/* Clean footer hint */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 text-xs text-white font-semibold">
        <span className="ink-panel rounded-xl px-3.5 py-2">
          WASD mover · Scroll zoom (1ª / 3ª / Tática / Top-Down) · Clique trava o mouse · E interage
        </span>
        <span className="ink-panel hidden rounded-xl px-3.5 py-2 text-red-200 sm:inline">Banco na Vercel · Multiplayer federado</span>
      </div>
    </div>
  );
}
