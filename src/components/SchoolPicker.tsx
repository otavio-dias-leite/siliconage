import { SCHOOLS, SKIN_TONES, type SchoolId } from '../game/alpha/schools';
import { ASSET_MANIFEST, assetCssPosition } from '../game/alpha/assets';

export interface AlphaCreationChoices {
  skinTone: string;
  school: SchoolId;
  facultyId: string;
  specializationId: string;
}

/** Fase 4: nasce infantil na escola — aparência + escola/faculdade/especialização. */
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
    <div className="space-y-3 rounded-xl border-2 border-red-900 bg-black/60 p-3">
      <p className="text-xs font-extrabold uppercase tracking-wider text-red-300">
        Alpha 1.0 · Você nasce infantil, na escola
      </p>
      <div>
        <span className="block text-xs font-bold text-stone-300 mb-1.5">Cor da pele</span>
        <div className="flex gap-1.5">
          {SKIN_TONES.map((tone) => (
            <button key={tone} type="button" aria-label={`Pele ${tone}`}
              onClick={() => onChange({ ...value, skinTone: tone })}
              className={`h-8 w-8 rounded-full border-2 cursor-pointer ${value.skinTone === tone ? 'border-red-400 scale-110' : 'border-stone-600'}`}
              style={{ backgroundColor: tone }} />
          ))}
        </div>
      </div>
      <div>
        <span className="block text-xs font-bold text-stone-300 mb-1.5">Escolha sua escola no mapa</span>
        <div className="grid grid-cols-3 gap-2">
          {SCHOOLS.map((s) => {
            const asset = ASSET_MANIFEST[s.spriteKey];
            return (
              <button key={s.id} type="button" onClick={() => pickSchool(s.id)}
                className={`rounded-lg border-2 p-2 text-center cursor-pointer ${value.school === s.id ? 'border-red-400 bg-red-950/50' : 'border-stone-700 bg-stone-950'}`}>
                {asset && (
                  <span className="mx-auto block h-16 w-16"
                    style={{
                      backgroundImage: `url(${asset.sheet})`, backgroundSize: '400% 200%',
                      backgroundPosition: assetCssPosition(asset), backgroundRepeat: 'no-repeat',
                    }} />
                )}
                <span className="mt-1 block text-[11px] font-extrabold text-white">{s.name}</span>
                <span className="block text-[10px] text-stone-400">{s.description}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-bold text-stone-300">Faculdade
          <select value={faculty.id}
            onChange={(e) => {
              const f = school.faculties.find((x) => x.id === e.target.value)!;
              onChange({ ...value, facultyId: f.id, specializationId: f.specializations[0].id });
            }}
            className="mt-1 w-full rounded bg-stone-950 border border-stone-700 px-2 py-2 text-xs text-white">
            {school.faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold text-stone-300">Especialização
          <select value={spec.id}
            onChange={(e) => onChange({ ...value, specializationId: e.target.value })}
            className="mt-1 w-full rounded bg-stone-950 border border-stone-700 px-2 py-2 text-xs text-white">
            {faculty.specializations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      <p className="text-[11px] text-stone-300">
        Itens iniciais de {spec.name}: <strong className="text-red-200">
          {[...spec.starterItems, ...spec.starterEquipment].join(', ')}</strong>
      </p>
    </div>
  );
}
