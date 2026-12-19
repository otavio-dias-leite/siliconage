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
import { AlphaSprite } from './SpriteArt';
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
  size = 320,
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
      style={{ width: '100%', maxWidth: size, aspectRatio: '1 / 1' }}
      className="mx-auto block drop-shadow-[0_10px_14px_rgba(0,0,0,0.6)]"
    />
  );
}

/** Amostras grandes e clicáveis de aparência (cabelo / olhos). */
function AppearanceSwatches<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: Array<{ id: T; label: string; swatch: string }>;
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <section aria-label={label}>
      <span className="sa-section-label text-sm text-stone-100 mb-3">{label}</span>
      <div className="grid grid-cols-2 gap-3">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            data-selected={value === opt.id}
            aria-pressed={value === opt.id}
            onClick={() => onPick(opt.id)}
            className="sa-card cursor-pointer rounded-2xl px-3 py-3 text-sm font-extrabold text-stone-100 flex items-center gap-3"
          >
            <span
              className="sa-swatch h-10 w-10 shrink-0 rounded-full"
              data-selected={value === opt.id}
              style={{ backgroundColor: opt.swatch }}
            />
            <span className="text-left leading-tight">{opt.label}</span>
          </button>
        ))}
      </div>
    </section>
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
      className="sa-backdrop fixed inset-0 z-30 flex flex-col px-3 py-3 sm:px-6 sm:py-4"
      data-testid="character-select-screen"
    >
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[1680px] flex-col">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="ink-button cursor-pointer flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-stone-100"
          >
            <ArrowLeft className="w-4 h-4" />
            Menu
          </button>

          <div className="flex items-center gap-3 text-center">
            <AlphaSprite assetKey="creatures.slime" size={52} className="sa-bob hidden lg:inline-block" />
            <div>
              <h2 className="ink-outline-text text-xl sm:text-3xl font-extrabold uppercase tracking-wider text-white leading-none">
                {creating ? 'Criar Personagem' : 'Seleção de Personagem'}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-stone-200 font-semibold">
                {accountLabel} · {isOnline ? 'Salvo na Vercel' : 'Salvo Localmente'}
              </p>
            </div>
            <AlphaSprite assetKey="creatures.dragao_bebe" size={52} className="sa-bob hidden lg:inline-block" />
          </div>

          <div className="ink-panel px-3.5 py-2 rounded-xl text-sm font-bold text-amber-300 font-tabular">
            Slot {activeIndex + 1} / 4
          </div>
        </div>

        {loadError && !loading && (
          <div
            role="alert"
            className="mt-3 flex w-full shrink-0 flex-col items-center gap-3 rounded-2xl border-2 border-red-500 bg-red-950/95 px-4 py-3 text-center text-sm font-bold text-red-100 shadow"
          >
            <span>{loadError}</span>
            {onRetryLoadSlots && (
              <button
                type="button"
                onClick={onRetryLoadSlots}
                className="ink-button cursor-pointer rounded-lg px-4 py-2 text-sm font-extrabold uppercase tracking-wider text-white"
              >
                Tentar novamente
              </button>
            )}
          </div>
        )}

        {/* Palco central largo */}
        <div className="mt-3 flex min-h-0 flex-1 items-stretch gap-2 sm:gap-4">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Slot anterior"
            className="ink-button cursor-pointer self-center p-3 rounded-xl text-white shrink-0"
          >
            <ChevronLeft className="w-7 h-7" />
          </button>

          <div className="sa-panel min-h-0 min-w-0 flex-1 rounded-2xl p-4 sm:p-6 text-stone-100">
            {loading ? (
              <div className="flex h-full items-center justify-center py-16 text-center text-base text-stone-300">
                Carregando slots da sua conta...
              </div>
            ) : activeSlot && !creating ? (
              /* PERSONAGEM EXISTENTE */
              <div className="sa-scroll grid h-full min-h-0 items-center gap-6 overflow-y-auto pr-1 md:grid-cols-[minmax(260px,420px)_minmax(0,1fr)] lg:gap-10">
                <div className="sa-stage relative rounded-2xl border-2 border-stone-800 px-4 py-5">
                  <LayeredPreviewCanvas
                    appearance={{
                      hairTone: activeSlot.hairTone,
                      eyeTone: activeSlot.eyeTone,
                      armorId: activeSlot.armorId,
                      weaponId: activeSlot.weaponId,
                    }}
                    size={380}
                  />
                </div>

                <div className="w-full text-center md:text-left">
                  <span className="text-sm font-bold uppercase tracking-wider text-emerald-400">
                    Slot {activeIndex + 1} · Nível {activeSlot.level}
                  </span>
                  <h3 className="text-4xl sm:text-5xl font-extrabold text-white mt-1 leading-none">
                    {activeSlot.name}
                  </h3>
                  <p className="text-base text-stone-200 mt-3">
                    Região atual:{' '}
                    <strong className="text-amber-300">
                      {REGIONS[activeSlot.region]?.name || 'Pradaria Primária'}
                    </strong>
                  </p>
                  <p className="text-sm text-stone-400 mt-1 font-tabular">
                    Slimes derrotados: {activeSlot.slimesDefeated} · XP: {activeSlot.xp}
                  </p>

                  <div className="mt-7 flex max-w-xl flex-col gap-3">
                    <button
                      type="button"
                      disabled={enteringWorld}
                      onClick={() => onContinueCharacter(activeSlot)}
                      className="ink-cta cursor-pointer flex items-center justify-center gap-2 px-6 py-4 rounded-xl text-base font-extrabold uppercase tracking-wider text-white disabled:cursor-wait disabled:opacity-60"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      {enteringWorld ? 'Conectando ao mundo…' : 'Continuar Aventura'}
                    </button>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenWorldMapForSlot(activeSlot)}
                        className="ink-button cursor-pointer flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-amber-200"
                      >
                        <Compass className="w-4 h-4" />
                        Escolher Região
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSlot(activeIndex)}
                        className="ink-button cursor-pointer flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-red-300"
                      >
                        <Trash2 className="w-4 h-4" />
                        Apagar Slot
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : creating ? (
              /* CRIAÇÃO: preview+nome | escola/faculdade | aparência */
              <div className="grid h-full min-h-0 gap-5 overflow-y-auto sa-scroll pr-1 md:grid-cols-[290px_minmax(0,1fr)] md:overflow-visible xl:grid-cols-[350px_minmax(0,1fr)] xl:gap-7">
                {/* Coluna do preview, nome e confirmar — sempre visível */}
                <div className="flex min-h-0 flex-col gap-4 md:overflow-y-auto md:sa-scroll md:pr-1">
                  <div className="sa-stage relative rounded-2xl border-2 border-stone-800 px-3 pt-4 pb-2">
                    <LayeredPreviewCanvas
                      appearance={{ hairTone, eyeTone, armorId, weaponId }}
                      size={300}
                    />
                    <p className="pb-1 text-center text-[11px] font-bold uppercase tracking-wider text-stone-400">
                      Seu personagem · Slot {activeIndex + 1}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="char-name-input" className="sa-section-label text-sm text-stone-100 mb-2.5">
                      Nome do Personagem
                    </label>
                    <input
                      id="char-name-input"
                      type="text"
                      maxLength={24}
                      value={charName}
                      onChange={(e) => setCharName(e.target.value)}
                      placeholder="Ex: Lyra ou Kael"
                      className="w-full rounded-xl bg-stone-950 border-2 border-stone-600 px-4 py-3.5 text-lg font-bold text-white placeholder:text-stone-500 focus:border-red-400 focus:outline-none"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="rounded-lg bg-red-950/90 px-3 py-2 text-sm font-bold text-red-200">
                      {error}
                    </p>
                  )}

                  <div className="mt-auto flex flex-col gap-2.5 pb-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmCreate}
                      className="ink-cta cursor-pointer w-full px-5 py-4 rounded-xl text-base font-extrabold uppercase tracking-wider text-white disabled:opacity-60"
                    >
                      {saving ? 'Salvando...' : 'Confirmar e Entrar no Campo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreating(false)}
                      className="ink-button cursor-pointer w-full px-5 py-3 rounded-xl text-sm font-bold text-stone-200"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>

                {/* Colunas de escolha com rolagem interna elegante */}
                <div className="relative min-h-0 md:overflow-y-auto md:sa-scroll md:pr-2">
                  <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
                    <SchoolPicker value={alpha} onChange={setAlpha} />

                    <div className="space-y-6">
                      <AppearanceSwatches
                        label="Tom de Cabelo"
                        options={HAIR_OPTIONS}
                        value={hairTone}
                        onPick={setHairTone}
                      />
                      <AppearanceSwatches
                        label="Cor dos Olhos"
                        options={EYE_OPTIONS}
                        value={eyeTone}
                        onPick={setEyeTone}
                      />

                      {personas.length > 0 && (
                        <section aria-label="Modelos do Mundo">
                          <span className="sa-section-label text-sm text-stone-100 mb-3">
                            Modelos do Mundo
                          </span>
                          <p className="-mt-1 mb-3 text-xs text-stone-400">{personas.length} disponíveis</p>
                          <div className="grid grid-cols-1 gap-2.5">
                            {personas.map((persona) => (
                              <button
                                key={persona.id}
                                type="button"
                                data-selected={selectedPersonaId === persona.id}
                                aria-pressed={selectedPersonaId === persona.id}
                                onClick={() => {
                                  setSelectedPersonaId(persona.id);
                                  setHairTone(persona.hairTone);
                                  setEyeTone(persona.eyeTone);
                                  setArmorId(persona.armorId);
                                  setWeaponId(persona.weaponId);
                                }}
                                className="sa-card cursor-pointer rounded-2xl px-4 py-3 text-left"
                              >
                                <span className="block truncate text-sm font-extrabold text-white">{persona.name}</span>
                                <span className="mt-0.5 block text-xs leading-snug text-stone-300">{persona.description}</span>
                                <span className="mt-1.5 block text-[11px] font-bold uppercase tracking-wide text-red-300">
                                  {persona.armorId === 'gothic_plate' ? 'Armadura gótica' : 'Sem armadura'}
                                </span>
                              </button>
                            ))}
                          </div>
                        </section>
                      )}
                    </div>
                  </div>
                  <div aria-hidden className="pointer-events-none sticky bottom-0 z-10 hidden h-12 bg-gradient-to-t from-[#17131f] via-[#17131f]/70 to-transparent md:flex md:items-end md:justify-center">
                    <span className="pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500">role para ver mais</span>
                  </div>
                </div>
              </div>
            ) : (
              /* SLOT EM BRANCO */
              <div className="sa-scroll flex h-full min-h-0 flex-col items-center justify-center overflow-y-auto py-8 text-center">
                <div className="relative">
                  <div className="flex h-36 w-36 items-center justify-center rounded-3xl border-2 border-dashed border-stone-500 bg-stone-950/60">
                    <Plus className="w-14 h-14 text-stone-400" />
                  </div>
                  <AlphaSprite assetKey="creatures.slime" size={72} className="absolute -bottom-4 -right-10 sa-bob" />
                  <AlphaSprite assetKey="creatures.coelho" size={64} className="absolute -bottom-3 -left-10 sa-bob" />
                </div>
                <h3 className="mt-7 text-3xl font-extrabold text-white">
                  Slot {activeIndex + 1} em Branco
                </h3>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-300">
                  Nenhum personagem salvo neste espaço. Crie um novo viajante sem armadura e escolha sua região de partida.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(true);
                    setError(null);
                  }}
                  className="ink-cta mt-7 cursor-pointer flex items-center gap-2 px-8 py-4 rounded-xl text-base font-extrabold uppercase tracking-wider text-white"
                >
                  <Plus className="w-5 h-5" />
                  Criar Personagem
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={goNext}
            aria-label="Próximo slot"
            className="ink-button cursor-pointer self-center p-3 rounded-xl text-white shrink-0"
          >
            <ChevronRight className="w-7 h-7" />
          </button>
        </div>

        {/* Faixa dos 4 slots */}
        <div className="mt-3 grid shrink-0 grid-cols-4 gap-2.5 sm:gap-3">
          {slots.map((s, idx) => (
            <button
              key={idx}
              type="button"
              data-selected={idx === activeIndex}
              aria-pressed={idx === activeIndex}
              onClick={() => {
                setActiveIndex(idx);
                setCreating(false);
                setError(null);
              }}
              className="sa-card cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-stone-300"
            >
              <span className="block text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Slot {idx + 1}{s ? ` · Nível ${s.level}` : ''}
              </span>
              <span className="mt-0.5 block truncate text-sm font-extrabold text-white">
                {s ? s.name : 'Em branco'}
              </span>
              <span className="block truncate text-[11px] text-stone-400">
                {s ? (REGIONS[s.region]?.name ?? '') : 'Criar novo viajante'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
