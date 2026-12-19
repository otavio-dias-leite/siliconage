import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  compositeLayeredChibi,
  loadSharedLayeredAtlas,
} from '../game/LayeredChibiActor';
import { REGIONS } from '../game/WorldRegions';
import { SchoolPicker, type AlphaCreationChoices } from './SchoolPicker';
import type { FirebasePersonaPreset } from '../game/FirebasePersonas';
import type {
  CharacterAppearance,
  CharacterSlotData,
  EyeTone,
  HairTone,
} from '../game/types';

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
  onContinueCharacter: (slot: CharacterSlotData) => void;
  onCreateCharacter: (
    slotIndey: number,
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

const HAIR_OPTIONS: Array<{ id: HairTone; label: string; swatch: string }> = [
  { id: 'obsidian', label: 'Obsidiana', swatch: '#1d1b24' },
  { id: 'ash', label: 'Cinza', swatch: '#6c7080' },
  { id: 'crimson', label: 'Carmesim', swatch: '#8a1e2c' },
  { id: 'ivory', label: 'Marfim', swatch: '#ddd5c5' },
];

const EYE_OPTIONS: Array<{ id: EyeTone; label: string; swatch: string }> = [
  { id: 'crimson', label: 'Carmesim', swatch: '#dc2626' },
  { id: 'cyan', label: 'Ciano', swatch: '#06b6d4' },
  { id: 'amber', label: 'Âmbar', swatch: '#f59e0b' },
  { id: 'emerald', label: 'Esmeralda', swatch: '#10b981' },
];

function LayeredPreviewCanvas({
  appearance,
  size = 220,
}: {
  appearance: CharacterAppearance;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    const startMs = performance.now();

    loadSharedLayeredAtlas()
      .then((atlas) => {
        const render = () => {
          if (!alive) return;
          const canvas = canvasRef.current;
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              const elapsed = (performance.now() - startMs) / 1000;
              compositeLayeredChibi(ctx, atlas, {
                direction: 'S',
                animState: 'idle',
                gaitPhase: 0,
                animTime: elapsed,
                attackCombo: 0,
                attackProgress: -1,
                scaleX: 1,
                scaleY: 1,
                appearance,
              });
            }
          }
          raf = window.setTimeout(render, 90);
        };
        render();
      })
      .catch(() => {});

    return () => {
      alive = false;
      clearTimeout(raf);
    };
  }, [appearance]);

  return (
    <canvas
      ref={canvasRef}
      width={512}
      height={512}
      style={{ width: size, height: size }}
      className="mx-auto block drop-shadow-[0_6px_8px_rgba(0,0,0,0.5)]"
    />
  );
}

export function CharacterSelectScreen({
  slots,
  personas,
  loading,
  loadError = null,
  onRetryLoadSlots,
  accountLabel,
  isOnline,
  onBack,
  enteringWorld = false,
  onContinueCharacter,
  onCreateCharacter,
  onOpenWorldMapForSlot,
  onDeleteSlot,
}: CharacterSelectScreenProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [creating, setCreating] = useState(false);
  const [charName, setCharName] = useState('');
  const [hairTone, setHairTone] = useState<HairTone>('obsidian');
  const [eyeTone, setEyeTone] = useState<EyeTone>('crimson');
  const [armorId, setArmorId] = useState<CharacterAppearance['armorId']>('none');
  const [weaponId, setWeaponId] = useState<CharacterAppearance['weaponId']>('gothic_sword');
  const [alpha, setAlpha] = useState<AlphaCreationChoices>({
    skinTone: '#f1c27d', school: 'guerreiros', facultyId: 'lamina', specializationId: 'cavaleiro',
  });
  const [selectedPersonaId, setSelectedPersonaId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeSlot = slots[activeIndex] ?? null;

  const goPrev = () => {
    setCreating(false);
    setError(null);
    setActiveIndex((i) => (i + 3) % 4);
  };

  const goNext = () => {
    setCreating(false);
    setError(null);
    setActiveIndex((i) => (i + 1) % 4);
  };

  const handleConfirmCreate = async () => {
    const clean = charName.trim();
    if (clean.length < 2) {
      setError('Digite um nome com pelo menos 2 letras.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreateCharacter(activeIndex, clean, hairTone, eyeTone, armorId, weaponId, alpha);
      setCreating(false);
      setCharName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar personagem.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between bg-black/55 p-4 sm:p-8 overflow-y-auto"
      data-testid="character-select-screen"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 max-w-4xl w-full mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="ink-button cursor-pointer flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold text-stone-100"
        >
          <ArrowLeft className="w-4 h-4" />
          Menu
        </button>

        <div className="text-center">
          <h2 className="ink-outline-text text-xl sm:text-2xl font-extrabold uppercase tracking-wider text-white">
            Seleção de Personagem
          </h2>
          <p className="text-xs text-stone-200 font-semibold">
            {accountLabel} · {isOnline ? 'Salvo na Conta Firebase' : 'Salvo Localmente'}
          </p>
        </div>

        <div className="ink-panel px-3 py-1.5 rounded text-xs font-bold text-amber-300 font-tabular">
          Slot {activeIndex + 1} / 4
        </div>
      </div>

      {loadError && !loading && (
        <div
          role="alert"
          className="mx-auto mt-4 flex w-full max-w-4xl flex-col items-center gap-3 rounded bg-red-950/95 px-4 py-3 text-center text-xs font-bold text-red-100 shadow"
        >
          <span>{loadError}</span>
          {onRetryLoadSlots && (
            <button
              type="button"
              onClick={onRetryLoadSlots}
              className="ink-button cursor-pointer rounded px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white"
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {/* Center Carousel Stage */}
      <div className="my-auto py-4 max-w-4xl w-full mx-auto flex items-center justify-center gap-3 sm:gap-6">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Slot anterior"
          className="ink-button cursor-pointer p-3 rounded-lg text-white shrink-0"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="ink-panel flex-1 max-w-xl rounded-xl p-5 sm:p-7 text-stone-100">
          {loading ? (
            <div className="py-16 text-center text-sm text-stone-300">
              Carregando slots da sua conta...
            </div>
          ) : activeSlot && !creating ? (
            /* EXISTING CHARACTER SLOT */
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="w-52 h-52 rounded-lg bg-stone-950/75 border-2 border-stone-700 flex items-center justify-center shrink-0">
                <LayeredPreviewCanvas
                  appearance={{
                    hairTone: activeSlot.hairTone,
                    eyeTone: activeSlot.eyeTone,
                    armorId: activeSlot.armorId,
                    weaponId: activeSlot.weaponId,
                  }}
                  size={200}
                />
              </div>

              <div className="flex-1 w-full text-center sm:text-left">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Slot {activeIndex + 1} · Nível {activeSlot.level}
                </span>
                <h3 className="text-2xl font-extrabold text-white mt-0.5">
                  {activeSlot.name}
                </h3>
                <p className="text-xs text-stone-300 mt-1">
                  Região atual:{' '}
                  <strong className="text-amber-300">
                    {REGIONS[activeSlot.region]?.name || 'Pradaria Primária'}
                  </strong>
                </p>
                <p className="text-xs text-stone-400 mt-0.5 font-tabular">
                  Slimes derrotados: {activeSlot.slimesDefeated} · XP: {activeSlot.xp}
                </p>

                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    disabled={enteringWorld}
                    onClick={() => onContinueCharacter(activeSlot)}
                    className="ink-cta cursor-pointer flex items-center justify-center gap-2 px-4 py-3 rounded text-sm font-extrabold uppercase tracking-wider text-white disabled:cursor-wait disabled:opacity-60"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {enteringWorld ? 'Conectando ao mundo…' : 'Continuar Aventura'}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenWorldMapForSlot(activeSlot)}
                      className="ink-button cursor-pointer flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-bold text-amber-200"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      Escolher Região
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSlot(activeIndex)}
                      className="ink-button cursor-pointer flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-bold text-red-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Apagar Slot
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : creating ? (
            /* CHARACTER CREATION INSIDE EMPTY SLOT (UNARMORED BASE LAYER) */
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="w-48 h-48 rounded-lg bg-stone-950/75 border-2 border-stone-700 flex flex-col items-center justify-center shrink-0">
                <LayeredPreviewCanvas
                  appearance={{
                    hairTone,
                    eyeTone,
                    armorId,
                    weaponId,
                  }}
                  size={180}
                />
                <span className="text-[10px] uppercase tracking-wider text-stone-400 -mt-3 pb-1">
                  Base sem armadura
                </span>
              </div>

              <div className="flex-1 w-full space-y-3.5">
                <h3 className="text-lg font-extrabold text-white">
                  Criar Personagem — Slot {activeIndex + 1}
                </h3>

                {personas.length > 0 && (
                  <section className="w-full">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-red-300">Modelos do Firebase</span>
                      <span className="text-[10px] text-stone-500">{personas.length} disponíveis</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                      {personas.map((persona) => (
                        <button
                          key={persona.id}
                          type="button"
                          onClick={() => {
                            setSelectedPersonaId(persona.id);
                            setHairTone(persona.hairTone);
                            setEyeTone(persona.eyeTone);
                            setArmorId(persona.armorId);
                            setWeaponId(persona.weaponId);
                          }}
                          className={`rounded border p-2 text-left transition-colors ${selectedPersonaId === persona.id ? 'border-red-400 bg-red-950/40 text-white' : 'border-stone-700 bg-stone-950 text-stone-300 hover:border-stone-500'}`}
                        >
                          <span className="block truncate text-xs font-bold">{persona.name}</span>
                          <span className="mt-0.5 block truncate text-[10px] text-stone-500">{persona.description}</span>
                          <span className="mt-1 block text-[9px] uppercase tracking-wide text-red-300">
                            {persona.armorId === 'gothic_plate' ? 'Armadura gótica' : 'Sem armadura'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <SchoolPicker value={alpha} onChange={setAlpha} />
                <div>
                  <label htmlFor="char-name-input" className="block text-xs font-bold text-stone-300 mb-1">
                    Nome do Personagem
                  </label>
                  <input
                    id="char-name-input"
                    type="text"
                    maxLength={24}
                    value={charName}
                    onChange={(e) => setCharName(e.target.value)}
                    placeholder="Ex: Lyra ou Kael"
                    className="w-full px-3 py-2 rounded bg-stone-950 border-2 border-stone-700 text-sm text-white focus:border-red-400 focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-xs font-bold text-stone-300 mb-1.5">
                    Tom de Cabelo
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {HAIR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setHairTone(opt.id)}
                        className={`cursor-pointer px-2.5 py-1.5 rounded text-xs font-bold border-2 flex items-center justify-center gap-1.5 ${
                          hairTone === opt.id
                            ? 'border-red-400 bg-stone-800 text-white'
                            : 'border-stone-700 bg-stone-950 text-stone-400'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-stone-300 mb-1.5">
                    Cor dos Olhos
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {EYE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEyeTone(opt.id)}
                        className={`cursor-pointer px-2.5 py-1.5 rounded text-xs font-bold border-2 flex items-center justify-center gap-1.5 ${
                          eyeTone === opt.id
                            ? 'border-red-400 bg-stone-800 text-white'
                            : 'border-stone-700 bg-stone-950 text-stone-400'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-xs font-bold text-red-400">
                    {error}
                  </p>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleConfirmCreate}
                    className="ink-cta flex-1 cursor-pointer py-2.5 rounded text-xs font-extrabold uppercase tracking-wider text-white disabled:opacity-60"
                  >
                    {saving ? 'Salvando...' : 'Confirmar e Escolher Região'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="ink-button cursor-pointer px-3.5 py-2.5 rounded text-xs font-bold text-stone-300"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* BLANK / EMPTY SLOT (ALL SLOTS START EMPTY FOR NEW ACCOUNTS!) */
            <div className="py-10 text-center flex flex-col items-center">
              <div className="w-28 h-28 rounded-xl border-2 border-dashed border-stone-600 bg-stone-950/50 flex items-center justify-center mb-4">
                <Plus className="w-10 h-10 text-stone-500" />
              </div>
              <h3 className="text-xl font-extrabold text-white">
                Slot {activeIndex + 1} em Branco
              </h3>
              <p className="mt-1.5 text-xs text-stone-400 max-w-xs">
                Nenhum personagem salvo neste espaço. Crie um novo viajante sem armadura e escolha sua região de partida.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCreating(true);
                  setError(null);
                }}
                className="ink-cta mt-6 cursor-pointer flex items-center gap-2 px-6 py-3 rounded text-sm font-extrabold uppercase tracking-wider text-white"
              >
                <Plus className="w-4 h-4" />
                Criar Personagem
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="Próximo slot"
          className="ink-button cursor-pointer p-3 rounded-lg text-white shrink-0"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Bottom 4-Slot Quick Strip */}
      <div className="max-w-2xl w-full mx-auto grid grid-cols-4 gap-2.5">
        {slots.map((s, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              setActiveIndex(idx);
              setCreating(false);
              setError(null);
            }}
            className={`cursor-pointer p-2.5 rounded-lg border-2 text-left transition-colors ${
              idx === activeIndex
                ? 'bg-stone-900 border-red-400 text-white'
                : 'bg-stone-950/85 border-stone-800 text-stone-400 hover:border-stone-600'
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Slot {idx + 1}
            </div>
            <div className="text-xs font-extrabold truncate mt-0.5">
              {s ? s.name : 'Em branco'}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
