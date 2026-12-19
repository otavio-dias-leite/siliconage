import { LogOut, Volume2, VolumeX, X } from 'lucide-react';

interface OptionsModalProps {
  open: boolean;
  muted: boolean;
  accountEmail: string | null;
  onClose: () => void;
  onToggleMute: () => void;
  onSignOut: () => void;
}

export function OptionsModal({
  open,
  muted,
  accountEmail,
  onClose,
  onToggleMute,
  onSignOut,
}: OptionsModalProps) {
  if (!open) return null;

  return (
    <div
      className="sa-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Opções do Jogo"
    >
      <div className="sa-panel sa-modal-in w-full max-w-md rounded-2xl p-6 text-stone-100 my-auto">
        <div className="flex items-center justify-between border-b-2 border-stone-800 pb-3">
          <h2 className="text-lg font-extrabold uppercase tracking-wider text-white">
            Opções
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar opções"
            className="ink-button cursor-pointer p-1.5 rounded-xl text-stone-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm">
          {/* Audio toggle */}
          <div className="flex items-center justify-between">
            <div>
              <p className="font-bold text-white">Áudio</p>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={!muted}
              className="ink-button cursor-pointer flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              {muted ? 'Mudo' : 'Ativo'}
            </button>
          </div>

          {/* Account management */}
          {accountEmail && (
            <div className="border-t border-stone-700 pt-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-300 truncate">{accountEmail}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="ink-button cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-300 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Desconectar
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="ink-cta cursor-pointer px-5 py-2.5 rounded-2xl text-xs font-extrabold uppercase tracking-wider text-white"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
