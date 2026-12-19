import { SCHOOLS, SKIN_TONES, type SchoolId } from '../game/alpha/schools';
import { AlphaSprite } from './SpriteArt';

export interface AlphaCreationChoices {
  skinTone: string;
  school: SchoolId;
  facultyId: string;
  specializationId: string;
}

/** Arte grande de cada escola (estabelecimento) no card. */
const SCHOOL_BUILDING: Record<SchoolId, string> = {
  magos: 'schools.torre_magos',
  guerreiros: 'schools.academia_guerreiros',
  ladinos: 'schools.guilda_ladinos',
};

/**
 * Fase 4: nasce infantil na escola — fluxo escola → faculdade →
 * especialização → aparência (pele). Cards grandes e espaçados, arte chibi.
 */
export function SchoolPicker({ value, onChange }: {
  value: AlphaCreationChoices;
  onChange: (v: AlphaCreationChoices) => void;
}) {
  const school = SCHOOLS.find((s) => s.id === value.school) ?? SCHOOLS[0];
  const faculty = school.faculties.find((f) => f.id === value.facultyId) ?? school.faculties[0];
  const spec = faculty.specializations.find((s) => s.id === value.specializationId) ?? faculty.specializations[0];

  const pickSchool = (id: SchoolId) => {
    const s = SCHOOLS.find((x) => x.id === id)!;
    onChange({ ...value, school: id, facultyId: s.faculties[0].id, specializationId: s.faculties[0].specializations[0].id });
  };

  return (
    <div className="space-y-5">
      <p className="text-sm font-extrabold uppercase tracking-wider text-red-300">
        Alpha 1.0 · Você nasce infantil, na escola
      </p>

      {/* 1 · Escola — cards grandes com arte */}
      <section aria-label="Escolha sua escola">
        <span className="sa-section-label text-sm text-stone-100 mb-3">
          1 · Escolha sua escola no mapa
        </span>
        <div className="grid grid-cols-1 min-[520px]:grid-cols-3 gap-3">
          {SCHOOLS.map((s) => (
            <button
              key={s.id}
              type="button"
              data-selected={value.school === s.id}
              aria-pressed={value.school === s.id}
              onClick={() => pickSchool(s.id)}
              className="sa-card cursor-pointer rounded-2xl px-3 pt-3 pb-4 text-center text-stone-200"
            >
              <span className="relative mx-auto block w-fit">
                <AlphaSprite assetKey={SCHOOL_BUILDING[s.id]} size={104} title={s.name} />
                <AlphaSprite
                  assetKey={s.spriteKey}
                  size={56}
                  className="absolute -bottom-2 -right-7 sa-bob"
                />
              </span>
              <span className="mt-3 block text-base font-extrabold text-white leading-tight">{s.name}</span>
              <span className="mt-1 block text-xs leading-snug text-stone-300">{s.description}</span>
              {value.school === s.id && (
                <span className="mt-2 inline-block rounded-full bg-red-700 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
                  Escolhida
                </span>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* 2 · Faculdade */}
      <section aria-label="Faculdade">
        <span className="sa-section-label text-sm text-stone-100 mb-3">
          2 · Faculdade — {school.name}
        </span>
        <div className="grid grid-cols-1 min-[520px]:grid-cols-2 gap-3">
          {school.faculties.map((f) => (
            <button
              key={f.id}
              type="button"
              data-selected={faculty.id === f.id}
              aria-pressed={faculty.id === f.id}
              onClick={() => onChange({ ...value, facultyId: f.id, specializationId: f.specializations[0].id })}
              className="sa-card cursor-pointer rounded-2xl px-4 py-3.5 text-left"
            >
              <span className="block text-base font-extrabold text-white">{f.name}</span>
              <span className="mt-0.5 block text-xs text-stone-300">
                {f.specializations.map((x) => x.name).join(' · ')}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 3 · Especialização */}
      <section aria-label="Especialização">
        <span className="sa-section-label text-sm text-stone-100 mb-3">
          3 · Especialização — {faculty.name}
        </span>
        <div className="grid grid-cols-1 min-[520px]:grid-cols-2 gap-3">
          {faculty.specializations.map((s) => (
            <button
              key={s.id}
              type="button"
              data-selected={spec.id === s.id}
              aria-pressed={spec.id === s.id}
              onClick={() => onChange({ ...value, specializationId: s.id })}
              className="sa-card cursor-pointer rounded-2xl px-4 py-3.5 text-left"
            >
              <span className="block text-base font-extrabold text-white">{s.name}</span>
              <span className="mt-0.5 block text-xs leading-snug text-stone-300">
                Começa com: {[...s.starterItems, ...s.starterEquipment].join(', ')}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-stone-200">
          <span>
            Itens iniciais de <strong className="text-white">{spec.name}</strong>:
          </span>
          {[...spec.starterItems, ...spec.starterEquipment].map((item) => (
            <span key={item} className="sa-chip bg-red-950/80 text-xs text-red-100">
              {item}
            </span>
          ))}
        </p>
      </section>

      {/* 4 · Aparência: cor da pele, amostras grandes */}
      <section aria-label="Cor da pele">
        <span className="sa-section-label text-sm text-stone-100 mb-3">
          4 · Cor da pele
        </span>
        <div className="flex flex-wrap gap-3">
          {SKIN_TONES.map((tone) => (
            <button
              key={tone}
              type="button"
              aria-label={`Pele ${tone}`}
              aria-pressed={value.skinTone === tone}
              data-selected={value.skinTone === tone}
              onClick={() => onChange({ ...value, skinTone: tone })}
              className="sa-swatch h-12 w-12 cursor-pointer rounded-full"
              style={{ backgroundColor: tone }}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
