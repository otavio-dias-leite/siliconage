import type { Player } from './entities';

/**
 * Fase 4 — nascimento do player: nasce INFANTIL (pequeno), começa na escola,
 * monta a aparência, abre o mapa e escolhe a escola (magos/guerreiros/ladinos);
 * faculdade + especialização definem os itens iniciais.
 */
export type SchoolId = 'magos' | 'guerreiros' | 'ladinos';
export interface Specialization { id: string; name: string; starterItems: string[]; starterEquipment: string[] }
export interface Faculty { id: string; name: string; specializations: Specialization[] }
export interface School {
  id: SchoolId; name: string; description: string; spriteKey: string;
  faculties: Faculty[];
}

export const SKIN_TONES = ['#ffe0bd', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'] as const;
export const EYE_COLORS = ['#3b2314', '#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed'] as const;
export const HAIR_TONES = ['obsidian', 'ash', 'crimson', 'ivory'] as const;

export const SCHOOLS: School[] = [
  {
    id: 'magos', name: 'Escola de Magos', spriteKey: 'schools.mago',
    description: 'Magia elemental, cajados e alquimia.',
    faculties: [
      { id: 'elemental', name: 'Faculdade Elemental', specializations: [
        { id: 'piromante', name: 'Piromante', starterItems: ['cajado_fogo', 'pocao_vida'], starterEquipment: ['manto_mago'] },
        { id: 'hidromante', name: 'Hidromante', starterItems: ['cajado_agua', 'pocao_vida'], starterEquipment: ['manto_mago'] },
      ] },
      { id: 'arcana', name: 'Faculdade Arcana', specializations: [
        { id: 'alquimista', name: 'Alquimista', starterItems: ['cajado_silicio', 'frasco_alquimia'], starterEquipment: ['manto_mago'] },
      ] },
    ],
  },
  {
    id: 'guerreiros', name: 'Escola de Guerreiros', spriteKey: 'schools.guerreiro',
    description: 'Espadas, escudos e montarias de batalha.',
    faculties: [
      { id: 'lamina', name: 'Faculdade da Lâmina', specializations: [
        { id: 'cavaleiro', name: 'Cavaleiro', starterItems: ['espada_treino', 'pocao_vida'], starterEquipment: ['armadura_placas', 'sela_couro'] },
        { id: 'berserker', name: 'Berserker', starterItems: ['machado_treino'], starterEquipment: ['armadura_placas'] },
      ] },
      { id: 'forja', name: 'Faculdade da Forja', specializations: [
        { id: 'ferreiro_guerreiro', name: 'Ferreiro de Batalha', starterItems: ['martelo_forja'], starterEquipment: ['armadura_placas'] },
      ] },
    ],
  },
  {
    id: 'ladinos', name: 'Escola de Ladinos', spriteKey: 'schools.ladino',
    description: 'Furtividade, arcos e sombra.',
    faculties: [
      { id: 'sombra', name: 'Faculdade da Sombra', specializations: [
        { id: 'assassino', name: 'Assassino', starterItems: ['adaga_sombra', 'pocao_vida'], starterEquipment: ['capuz_ladino'] },
        { id: 'patrulheiro', name: 'Patrulheiro', starterItems: ['arco_madeira', 'flechas'], starterEquipment: ['capuz_ladino'] },
      ] },
    ],
  },
];

export interface NewPlayerChoices {
  name: string; ownerUid: string; characterId: string;
  skinTone: string; eyeColor: string; hairTone: string;
  school: SchoolId; facultyId: string; specializationId: string;
}

/** Cria o player infantil na escola, com itens iniciais da especialização. */
export function createNewPlayer(c: NewPlayerChoices): Player {
  const school = SCHOOLS.find((s) => s.id === c.school);
  const faculty = school?.faculties.find((f) => f.id === c.facultyId);
  const spec = faculty?.specializations.find((s) => s.id === c.specializationId);
  if (!school || !faculty || !spec) throw new Error('Escola, faculdade ou especialização inválida.');
  return {
    kind: 'player', id: c.characterId, name: c.name, element: 'luz',
    description: `Aluno infantil da ${school.name} (${spec.name}).`,
    spriteKey: school.spriteKey, ownerUid: c.ownerUid, characterId: c.characterId,
    appearance: { skinTone: c.skinTone, eyeColor: c.eyeColor, hairTone: c.hairTone },
    school: c.school, age: 'infantil',
    stats: { vida: 50, vidaMax: 50, inteligencia: 5, forca: 5, agilidade: 6, destreza: 6 },
    relationships: [], pocket: spec.starterItems.slice(1),
    equippedItemId: spec.starterItems[0] ?? null,
    equippedEquipmentIds: [...spec.starterEquipment], money: 20,
  };
}
/** Escala visual: infantil é pequeno; adulto cresce. */
export const ageScale = (age: Player['age']) => (age === 'infantil' ? 0.62 : 1);
