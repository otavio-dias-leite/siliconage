import { LogOut, Volume2, VolumeX, X } from 'lucide-react';
import { SaButton, SaPanel, SaTitle } from './ui';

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
      className="sa-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Opções"
    >
      <SaPanel className="sa-modal-in w-full max-w-sm">
        <div className="flex items-center justify-between">
          <SaTitle>Opções</SaTitle>
          <button type="button" onClick={onClose} aria-label="Fechar" className="sa-icon-btn">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-white">Áudio</span>
            <SaButton className="sa-btn-sm" onClick={onToggleMute} aria-pressed={!muted}>
              {muted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
              {muted ? 'Mudo' : 'Ativo'}
            </SaButton>
          </div>

          {accountEmail && (
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-bold text-white">{accountEmail}</span>
              <SaButton className="sa-btn-sm shrink-0" onClick={onSignOut}>
                <LogOut className="h-4 w-4" /> Sair
              </SaButton>
            </div>
          )}

          <SaButton variant="primary" className="mt-2 w-full" onClick={onClose}>
            Fechar
          </SaButton>
        </div>
      </SaPanel>
    </div>
  );
}
