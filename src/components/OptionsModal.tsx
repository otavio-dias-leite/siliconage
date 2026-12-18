import { LogOut, MousePointer, Volume2, VolumeX, X } from 'lucide-react';
import type { CameraMode } from '../game/types';

interface OptionsModalProps {
  open: boolean;
  muted: boolean;
  mouseSensitivity: number;
  cameraMode: CameraMode;
  accountEmail: string | null;
  onClose: () => void;
  onToggleMute: () => void;
  onChangeSensitivity: (val: number) => void;
  onChangeCameraMode: (mode: CameraMode) => void;
  onSignOut: () => void;
}

export function OptionsModal({
  open,
  muted,
  mouseSensitivity,
  cameraMode,
  accountEmail,
  onClose,
  onToggleMute,
  onChangeSensitivity,
  onChangeCameraMode,
  onSignOut,
}: OptionsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Opções do Jogo"
    >
      <div className="ink-panel w-full max-w-md rounded-lg p-6 text-stone-100">
        <div className="flex items-center justify-between border-b border-stone-700 pb-3">
          <h2 className="text-lg font-extrabold uppercase tracking-wider text-white">
            Opções
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar opções"
            className="ink-button cursor-pointer p-1.5 rounded text-stone-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm">
          {/* Audio toggle */}
          <div className="flex items-center justify-between">
            <div>
              <p className="font-bold text-white">Áudio e Efeitos</p>
              <p className="text-xs text-stone-400">Passos, saltos, golpes e ambiente</p>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className="ink-button cursor-pointer flex items-center gap-2 px-3.5 py-2 rounded text-xs font-bold uppercase"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              {muted ? 'Mudo' : 'Ativo'}
            </button>
          </div>

          {/* Mouse Game Mode sensitivity */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="mouse-sens-slider" className="font-bold text-white flex items-center gap-1.5">
                <MousePointer className="w-3.5 h-3.5 text-amber-300" />
                Sensibilidade do Mouse (Modo Jogo)
              </label>
              <span className="font-tabular text-xs font-bold text-amber-300">
                {mouseSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              id="mouse-sens-slider"
              type="range"
              min="0.4"
              max="2.2"
              step="0.1"
              value={mouseSensitivity}
              onChange={(e) => onChangeSensitivity(Number(e.target.value))}
              className="w-full accent-red-500 cursor-pointer"
            />
            <p className="mt-1 text-[11px] text-stone-400">
              Clique na tela durante o jogo para travar o cursor sem bordas. Pressione ESC ou TAB para soltar.
            </p>
          </div>

          {/* Camera mode selector */}
          <div>
            <p className="font-bold text-white mb-2">Modo de Câmera</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'first', label: '1ª Pessoa' },
                  { id: 'third', label: '3ª Pessoa' },
                  { id: 'tactical', label: 'Tática' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeCameraMode(m.id)}
                  className={`cursor-pointer px-2.5 py-2 rounded text-xs font-bold border-2 transition-colors ${
                    cameraMode === m.id
                      ? 'bg-red-700 border-red-400 text-white'
                      : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Account management */}
          {accountEmail && (
            <div className="border-t border-stone-700 pt-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-stone-400">Conta conectada</p>
                <p className="text-xs font-bold text-emerald-300 truncate">{accountEmail}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="ink-button cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded text-xs font-bold text-red-300 shrink-0"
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
            className="ink-cta cursor-pointer px-5 py-2.5 rounded text-xs font-extrabold uppercase tracking-wider text-white"
          >
            Salvar e Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
