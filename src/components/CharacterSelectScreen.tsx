import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Play, Plus, Trash2 } from 'lucide-react';
import {
  compositeLayeredChibi,
  loadSharedLayeredAtlas,
} from '../game/LayeredChibiActor';
import type { AlphaCreationChoices } from './SchoolPicker';
import type { FirebasePersonaPreset } from '../game/FirebasePersonas';
import type {
  CharacterAppearance,
  CharacterSlotData,
  EyeTone,
  HairTone,
} from '../game/types';
import { SaButton, SaTitle } from './ui';

interface CharacterSelectScreenProps {
  slots: Array<CharacterSlotData | null>;
  personas: FirebasePersonaPreset[];
  loading: boolean;
  loadError?: string | null;
  onRetryLoadSlots?: () => void;
  accountLabel: string;
  isOnline: boolean;
  onBack: () => void;
  enteringWorld?: boolean;
  initialSlotIndex?: number;
  onContinueCharacter: (slot: CharacterSlotData) => void;
  onCreateCharacter: (
    slotIndex: number,
    name: string,
    hairTone: HairTone,
    eyeTone: EyeTone,
    armorId?: CharacterAppearance['armorId'],
    weaponId?: CharacterAppearance['weaponId'],
    alpha?: AlphaCreationChoices,
  ) => Promise<void>;
  onOpenWorldMapForSlot: (slot: CharacterSlotData) => void;
  onDeleteSlot: (slotIndex: number) => Promise<void>;
}

/** Padrão de criação: só o nome. Escolas/personas/aparência ficam
 *  guardadas no código com estes valores, fora da tela. */
const DEFAULT_ALPHA: AlphaCreationChoices = {
  skinTone: '#f1c27d', school: 'guerreiros', facultyId: 'lamina', specializationId: 'cavaleiro',
};

function LayeredPreviewCanvas({ appearance }: { appearance: CharacterAppearance }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let alive = true;
    let timer = 0;
    const startMs = performance.now();
    loadSharedLayeredAtlas()
      .then((atlas) => {
        const render = () => {
          if (!alive) return;
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (ctx) {
            compositeLayeredChibi(ctx, atlas, {
              direction: 'S',
              animState: 'idle',
              gaitPhase: 0,
              animTime: (performance.now() - startMs) / 1000,
              attackCombo: 0,
              attackProgress: -1,
              scaleX: 1,
              scaleY: 1,
              appearance,
            });
          }
          timer = window.setTimeout(render, 90);
        };
        render();
      })
      .catch(() => {});
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [appearance]);

  return (
    <canvas
      ref={canvasRef}
      width={512}
      height={512}
      style={{ width: '100%', maxWidth: 320, aspectRatio: '1 / 1' }}
      className="mx-auto block"
    />
  );
}

export function CharacterSelectScreen({
  slots,
  loading,
  loadError = null,
  onRetryLoadSlots,
  onBack,
  enteringWorld = false,
  initialSlotIndex = 0,
  onContinueCharacter,
  onCreateCharacter,
  onDeleteSlot,
}: CharacterSelectScreenProps) {
  const [activeIndex, setActiveIndex] = useState(() => Math.min(3, Math.max(0, initialSlotIndex)));
  const [creating, setCreating] = useState(false);
  const [charName, setCharName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeSlot = slots[activeIndex] ?? null;

  const pick = (index: number) => {
    setActiveIndex(index);
    setCreating(false);
    setError(null);
  };

  const handleConfirmCreate = async () => {
    const clean = charName.trim();
    if (clean.length < 2) {
      setError('Nome com pelo menos 2 letras.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreateCharacter(activeIndex, clean, 'obsidian', 'crimson', 'none', 'gothic_sword', DEFAULT_ALPHA);
      setCreating(false);
      setCharName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar personagem.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sa-backdrop fixed inset-0 z-30 flex flex-col p-4" data-testid="character-select-screen">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <SaButton className="sa-btn-sm" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" /> Menu
          </SaButton>
          <SaTitle>{creating ? 'Criar Personagem' : 'Personagem'}</SaTitle>
          <span className="sa-btn sa-btn-secondary sa-btn-sm pointer-events-none">
            {activeIndex + 1} / 4
          </span>
        </div>

        {loadError && !loading && (
          <div role="alert" className="sa-error mt-3 flex shrink-0 flex-col items-center gap-3 text-center">
            <span>{loadError}</span>
            {onRetryLoadSlots && (
              <SaButton className="sa-btn-sm" onClick={onRetryLoadSlots}>Tentar novamente</SaButton>
            )}
          </div>
        )}

        <div className="mt-3 flex min-h-0 flex-1 items-stretch gap-3">
          <button
            type="button"
            onClick={() => pick((activeIndex + 3) % 4)}
            aria-label="Slot anterior"
            className="sa-icon-btn shrink-0 self-center"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <div className="sa-panel min-h-0 min-w-0 flex-1 overflow-y-auto p-5 text-stone-100">
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-stone-300">
                Carregando…
              </div>
            ) : creating ? (
              <div className="mx-auto flex h-full max-w-sm flex-col justify-center gap-4">
                <div className="sa-stage sa-radius border-2 border-stone-800 p-3">
                  <LayeredPreviewCanvas
                    appearance={{ hairTone: 'obsidian', eyeTone: 'crimson', armorId: 'none', weaponId: 'gothic_sword' }}
                  />
                </div>
                <div>
                  <label htmlFor="char-name-input" className="sa-label">Nome</label>
                  <input
                    id="char-name-input"
                    type="text"
                    maxLength={24}
                    value={charName}
                    onChange={(e) => setCharName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') void handleConfirmCreate(); }}
                    placeholder="Nome"
                    className="sa-input w-full px-4"
                  />
                </div>
                {error && <p role="alert" className="sa-error">{error}</p>}
                <SaButton variant="primary" disabled={saving} onClick={handleConfirmCreate}>
                  {saving ? 'Salvando…' : 'Entrar'}
                </SaButton>
                <SaButton onClick={() => setCreating(false)}>Cancelar</SaButton>
              </div>
            ) : activeSlot ? (
              <div className="mx-auto flex h-full max-w-sm flex-col justify-center gap-4 text-center">
                <div className="sa-stage sa-radius border-2 border-stone-800 p-3">
                  <LayeredPreviewCanvas
                    appearance={{
                      hairTone: activeSlot.hairTone,
                      eyeTone: activeSlot.eyeTone,
                      armorId: activeSlot.armorId,
                      weaponId: activeSlot.weaponId,
                    }}
                  />
                </div>
                <div>
                  <h3 className="text-3xl font-extrabold text-white">{activeSlot.name}</h3>
                  <p className="mt-1 text-sm font-bold text-stone-300">Nível {activeSlot.level}</p>
                </div>
                <SaButton
                  variant="primary"
                  disabled={enteringWorld}
                  onClick={() => onContinueCharacter(activeSlot)}
                >
                  <Play className="h-5 w-5 fill-current" />
                  {enteringWorld ? 'Conectando…' : 'Jogar'}
                </SaButton>
                <SaButton onClick={() => onDeleteSlot(activeIndex)}>
                  <Trash2 className="h-4 w-4" /> Apagar
                </SaButton>
              </div>
            ) : (
              <div className="mx-auto flex h-full max-w-sm flex-col items-center justify-center gap-4 text-center">
                <div className="sa-radius flex h-32 w-32 items-center justify-center border-2 border-dashed border-stone-500">
                  <Plus className="h-12 w-12 text-stone-400" />
                </div>
                <h3 className="text-2xl font-extrabold text-white">Slot {activeIndex + 1}</h3>
                <SaButton
                  variant="primary"
                  className="w-full"
                  onClick={() => { setCreating(true); setError(null); }}
                >
                  <Plus className="h-5 w-5" /> Criar Personagem
                </SaButton>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => pick((activeIndex + 1) % 4)}
            aria-label="Próximo slot"
            className="sa-icon-btn shrink-0 self-center"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>

        <div className="mt-3 grid shrink-0 grid-cols-4 gap-3">
          {slots.map((s, idx) => (
            <button
              key={idx}
              type="button"
              data-selected={idx === activeIndex}
              aria-pressed={idx === activeIndex}
              onClick={() => pick(idx)}
              className="sa-card cursor-pointer px-3 py-2.5 text-left"
            >
              <span className="block text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Slot {idx + 1}
              </span>
              <span className="block truncate text-sm font-extrabold text-white">
                {s ? s.name : 'Em branco'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
