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
              <p className="font-bold text-white">Áudio e Efeitos</p>
              <p className="text-xs text-stone-400">Passos, saltos, golpes e ambiente</p>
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

          {/* Mouse Game Mode sensitivity */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="mouse-sens-slider" className="font-bold text-white flex items-center gap-1.5">
                <MousePointer className="w-3.5 h-3.5 text-amber-300" />
                Sensibilidade do Mouse (Modo Jogo)
              </label>
              <span className="sa-chip bg-stone-950 font-tabular text-xs text-amber-300">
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
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Modo de câmera">
              {(
                [
                  { id: 'first', label: '1ª Pessoa' },
                  { id: 'third', label: '3ª Pessoa' },
                  { id: 'tactical', label: 'Tática' },
                  { id: 'topdown', label: 'Top-Down' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={cameraMode === m.id}
                  data-active={cameraMode === m.id}
                  onClick={() => onChangeCameraMode(m.id)}
                  className="sa-tab cursor-pointer px-2 py-2.5 rounded-xl text-xs font-extrabold"
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-stone-400">
              Dica: a roda do mouse também troca de câmera, do 1ª pessoa ao top-down.
            </p>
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
            Salvar e Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
