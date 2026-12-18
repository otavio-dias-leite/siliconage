import type { User } from 'firebase/auth';
import { Download, LogIn, LogOut, Play, RotateCcw, Globe } from 'lucide-react';
import type { SaveGameData } from '../game/types';

interface TitleScreenProps {
  user: User | null;
  authBusy: boolean;
  authError?: string | null;
  saves: SaveGameData[];
  onStartNew: () => void;
  onContinue: (save: SaveGameData) => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onOpenDownloads: () => void;
  onOpenAtlas: () => void;
}

export function TitleScreen({
  user,
  authBusy,
  authError,
  saves,
  onStartNew,
  onContinue,
  onSignInGoogle,
  onSignOut,
  onOpenDownloads,
  onOpenAtlas,
}: TitleScreenProps) {
  const latestSave = saves[0] || null;

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-hidden bg-[#09060e]/65">
      {/* User-supplied Silicon Age Key Art Backdrop (includes iconic SILICON AGE logo in upper-left) */}
      <img
        src={`${import.meta.env.BASE_URL}assets/aistudio/image_3fd5d67a.png`}
        alt="Silicon Age — Castelo Carmesim sob a Lua Vermelha e a Torre Arcana"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(9,6,14,0.45) 0%, rgba(9,6,14,0.08) 38%, rgba(9,6,14,0.58) 72%, rgba(9,6,14,0.92) 100%)',
        }}
      />

      {/* Top Account Bar (minimal, unobtrusive) */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-4 sm:pt-5">
        <span className="font-gothic text-[11px] sm:text-sm tracking-[0.2em] text-[#e2d6f5] hud-text-shadow">
          IMPÉRIO CARMESIM · VERTICAL SLICE
        </span>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2.5 gothic-frame px-3 py-1.5 text-xs sm:text-sm">
              <span className="text-[#67e8f9] font-prose truncate max-w-[140px] sm:max-w-[160px]">
                {user.displayName || user.email}
              </span>
              <span aria-hidden="true" className="text-[#56466d]">
                ·
              </span>
              <span className="text-[#a89bc2] text-xs whitespace-nowrap">Nuvem Ativa</span>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sair da conta Google"
                className="ml-1 text-[#fca5a5] hover:text-white transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignInGoogle}
              className="gothic-frame px-3.5 py-2 flex items-center gap-2 text-xs sm:text-sm text-[#f3ecfc] hover:border-[#22d3ee] transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 text-[#22d3ee]" />
              <span>{authBusy ? 'Conectando...' : 'Entrar com Google'}</span>
            </button>
          )}
          {authError && !user && <p role="alert" className="max-w-[260px] text-right text-[11px] leading-snug text-[#ff9ca8]">{authError}</p>}
        </div>
      </div>

      {/* Main Lower-Left Gothic Menu Actions (positioned cleanly below the baked-in cover art logo) */}
      <div className="relative z-10 px-6 sm:px-14 max-w-md mt-auto mb-8 sm:mb-12">
        <div className="flex flex-col gap-3 max-w-[300px]">
          <button
            type="button"
            data-start="true"
            onClick={onStartNew}
            className="gothic-slot-active bg-[#8f182a] hover:bg-[#ad1e35] text-white font-gothic font-bold text-base tracking-wider px-6 py-3.5 flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Jogar Agora</span>
          </button>

          {latestSave && (
            <button
              type="button"
              onClick={() => onContinue(latestSave)}
              className="gothic-frame hover:border-[#22d3ee] text-[#f3ecfc] px-5 py-3 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 font-gothic text-sm font-bold">
                <RotateCcw className="w-4 h-4 text-[#22d3ee]" />
                Continuar
              </span>
              <span className="font-tabular text-xs text-[#cbbde0]">
                Lv.{latestSave.level} · {latestSave.source === 'cloud' ? 'Nuvem' : 'Local'}
              </span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenAtlas}
              className="gothic-frame hover:border-[#a855f7] text-[#e4daf2] px-3 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-gothic transition-colors cursor-pointer"
            >
              <Globe className="w-4 h-4 text-[#a855f7]" />
              <span>6 Regiões</span>
            </button>
            <button
              type="button"
              onClick={onOpenDownloads}
              className="gothic-frame hover:border-[#22d3ee] text-[#e4daf2] px-3 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-gothic transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#22d3ee]" />
              <span>PC / APK</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Safe-Margin Single-Line Controls Hint */}
      <div className="relative z-10 px-6 sm:px-14 pb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#c2b5d8] hud-text-shadow">
        <span>
          WASD Mover · Espaço Pular · Shift Esquiva · Clique/J Atacar · Q/C/E/R Magia Silícica · F Interagir
        </span>
        <span className="text-[#8e80a8]">WebGL 3D Pixel Art · IndexedDB + Firebase Cloud</span>
      </div>
    </div>
  );
}
