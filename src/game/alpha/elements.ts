/**
 * Alpha 1.0 — núcleo tipado da engine.
 * Todo objeto do jogo (vivo, item, equipamento, ambiente) segue o mesmo molde:
 * id + nome + tipo elemental + descrição. Variantes por tipo herdam o molde e
 * ganham peculiaridades próprias (cor, bônus, comportamento).
 */
export const ELEMENT_TYPES = [
  'fogo', 'agua', 'terra', 'ar', 'metal',
  'madeira', 'planta', 'robotico', 'sombra', 'luz',
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export interface ElementTraits {
  type: ElementType;
  label: string;
  accentHex: string;
  /** Peculiaridade mecânica do tipo. */
  perk: string;
  strongAgainst: ElementType[];
  weakAgainst: ElementType[];
}

export const ELEMENTS: Record<ElementType, ElementTraits> = {
  fogo:     { type: 'fogo', label: 'Fogo', accentHex: '#ef4444', perk: 'Queima ao longo do tempo; acende fogueiras.', strongAgainst: ['planta', 'madeira'], weakAgainst: ['agua', 'terra'] },
  agua:     { type: 'agua', label: 'Água', accentHex: '#38bdf8', perk: 'Nada sem perder fôlego; apaga fogo.', strongAgainst: ['fogo', 'terra'], weakAgainst: ['planta', 'robotico'] },
  terra:    { type: 'terra', label: 'Terra', accentHex: '#a16207', perk: 'Defesa alta em planalto; escava recursos.', strongAgainst: ['fogo', 'metal'], weakAgainst: ['agua', 'ar'] },
  ar:       { type: 'ar', label: 'Ar', accentHex: '#a5f3fc', perk: 'Pulo duplo e queda lenta.', strongAgainst: ['terra', 'planta'], weakAgainst: ['metal', 'sombra'] },
  metal:    { type: 'metal', label: 'Metal', accentHex: '#9ca3af', perk: 'Armadura natural; conduz eletricidade robótica.', strongAgainst: ['madeira', 'ar'], weakAgainst: ['fogo', 'terra'] },
  madeira:  { type: 'madeira', label: 'Madeira', accentHex: '#b45309', perk: 'Flutua e constrói rápido.', strongAgainst: ['agua', 'terra'], weakAgainst: ['fogo', 'metal'] },
  planta:   { type: 'planta', label: 'Planta', accentHex: '#22c55e', perk: 'Regenera vida sob luz do sol; fotossíntese.', strongAgainst: ['agua', 'terra'], weakAgainst: ['fogo', 'ar'] },
  robotico: { type: 'robotico', label: 'Robótico', accentHex: '#22d3ee', perk: 'Não sente fome; precisa de energia.', strongAgainst: ['sombra', 'agua'], weakAgainst: ['terra', 'luz'] },
  sombra:   { type: 'sombra', label: 'Sombra', accentHex: '#7c3aed', perk: 'Furtivo à noite; enxerga no escuro.', strongAgainst: ['luz', 'ar'], weakAgainst: ['luz', 'robotico'] },
  luz:      { type: 'luz', label: 'Luz', accentHex: '#facc15', perk: 'Cura aliados próximos; revela furtivos.', strongAgainst: ['sombra', 'robotico'], weakAgainst: ['sombra', 'terra'] },
};

/** Multiplicador de dano elemental: 1.5 forte, 0.75 fraco, 1 neutro. */
export function elementMultiplier(attacker: ElementType, defender: ElementType): number {
  if (ELEMENTS[attacker].strongAgainst.includes(defender)) return 1.5;
  if (ELEMENTS[attacker].weakAgainst.includes(defender)) return 0.75;
  return 1;
}

/** Molde comum de TODO objeto do jogo. */
export interface GameObjectBase {
  id: string;
  name: string;
  element: ElementType;
  description: string;
  /** Chave no manifesto de assets (src/game/alpha/assets.ts). */
  spriteKey: string;
}

/** Cria a variante elemental de um objeto-base (parente por tipo). */
export function elementalVariant<T extends GameObjectBase>(base: T, element: ElementType): T {
  return {
    ...base,
    id: `${base.id}_${element}`,
    name: `${base.name} de ${ELEMENTS[element].label}`,
    element,
    description: `${base.description} ${ELEMENTS[element].perk}`,
  };
}
