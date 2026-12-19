import { LogOut, Play, Settings, Shield } from 'lucide-react';
import { SaButton } from './ui';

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
        <div />
        {accountLabel && (
          <div className="sa-panel relative flex items-center gap-2 px-3.5 py-2 text-xs text-stone-200">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            <span className="text-white font-bold">{accountLabel}</span>
          </div>
        )}
      </div>

      {/* Left-aligned main title & 3 requested primary actions: Jogar, Opções, Sair */}
      <div className="relative my-auto max-w-md pointer-events-auto">
        <h1 className="ink-outline-text sa-fade-up text-5xl sm:text-7xl font-extrabold tracking-tight text-white leading-none">
          SILICON <span className="text-red-500">AGE</span>
        </h1>


        <nav
          aria-label="Menu Principal"
          className="sa-fade-up mt-6 flex flex-col gap-3 w-full max-w-xs" style={{ animationDelay: '260ms' }}
        >
          <SaButton variant="primary" data-start="true" onClick={onPlay}>
            <Play className="w-5 h-5 fill-current" />
            Jogar
          </SaButton>

          {isAdmin && <SaButton onClick={onOpenAdmin}><Shield className="w-4 h-4" /> Admin</SaButton>}
          <SaButton onClick={onOpenOptions}>
            <Settings className="w-4 h-4" />
            Opções
          </SaButton>

          <SaButton onClick={onExit}>
            <LogOut className="w-4 h-4" />
            Sair
          </SaButton>
        </nav>
      </div>

    </div>
  );
}
