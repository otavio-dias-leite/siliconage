import type { ElementType, GameObjectBase } from './elements';

/* ---------------- Habilidades e equipáveis ---------------- */
export interface Ability {
  id: string;
  name: string;
  description: string;
  element: ElementType;
  cooldownSec: number;
}

/** Item: equipa NA MÃO de personagem/player; concede habilidade. */
export interface HandItem extends GameObjectBase {
  kind: 'item';
  ability: Ability;
  damage: number;
  price: number;
}

/**
 * Equipamento: equipa em criatura/player/personagem; concede habilidade e
 * adiciona uma CAMADA visual sincronizada à animação do corpo (layerKey).
 * Ex.: sela no cavalo -> habilidade "montar" (ver mount.ts).
 */
export interface Equipment extends GameObjectBase {
  kind: 'equipment';
  ability: Ability;
  /** Camada de sprite desenhada sobre o corpo, seguindo a mesma animação. */
  layerKey: string;
  fitsOn: Array<'player' | 'personagem' | 'criatura'>;
  price: number;
}
export type Equipable = HandItem | Equipment;

export const ABILITIES: Record<string, Ability> = {
  montar: { id: 'montar', name: 'Montar e Comandar', description: 'Permite montar na criatura e comandar sua direção e velocidade.', element: 'madeira', cooldownSec: 0 },
  corte: { id: 'corte', name: 'Corte', description: 'Golpe corpo a corpo com a arma da mão.', element: 'metal', cooldownSec: 0.6 },
  magia: { id: 'magia', name: 'Projétil Arcano', description: 'Dispara energia do cajado.', element: 'luz', cooldownSec: 1.2 },
  furtivo: { id: 'furtivo', name: 'Furtividade', description: 'Fica quase invisível parado na sombra.', element: 'sombra', cooldownSec: 8 },
  protecao: { id: 'protecao', name: 'Proteção', description: 'Reduz dano recebido.', element: 'metal', cooldownSec: 0 },
};

export const SADDLE: Equipment = {
  kind: 'equipment', id: 'sela_couro', name: 'Sela de Couro', element: 'madeira',
  description: 'Equipe num cavalo para montar e comandá-lo.',
  spriteKey: 'equipables.sela', ability: ABILITIES.montar,
  layerKey: 'layer.sela', fitsOn: ['criatura'], price: 40,
};

/* ---------------- Vivos ---------------- */
export type AgeStage = 'infantil' | 'adulto';
export type RelationshipKind = 'amigo' | 'inimigo' | 'neutro' | 'esposa' | 'contratado';
export interface Relationship {
  targetId: string;
  kind: RelationshipKind;
  /** Para contratado: a quem serve (amigo/inimigo/esposa/neutro). */
  contractedFor?: Exclude<RelationshipKind, 'contratado'>;
  affinity: number; // -100..100
}

export interface LivingStats {
  vida: number; vidaMax: number;
  inteligencia: number; forca: number; agilidade: number; destreza: number;
}

export interface Living extends GameObjectBase {
  stats: LivingStats;
  age: AgeStage;
  relationships: Relationship[];
  /** Bolso: ids de itens que dropam ao morrer. */
  pocket: string[];
  equippedItemId: string | null;
  equippedEquipmentIds: string[];
  money: number;
}

export function relationshipWith(living: Living, targetId: string): Relationship {
  return living.relationships.find((r) => r.targetId === targetId)
    ?? { targetId, kind: 'neutro', affinity: 0 };
}
export function isHostileTo(living: Living, targetId: string): boolean {
  const r = relationshipWith(living, targetId);
  return r.kind === 'inimigo' || (r.kind === 'contratado' && r.contractedFor === 'inimigo');
}
/** Drops ao morrer: equipados + bolso. */
export function deathDrops(living: Living): string[] {
  return [living.equippedItemId, ...living.equippedEquipmentIds, ...living.pocket]
    .filter((x): x is string => Boolean(x));
}

/* ---------------- Personagem (NPC), Player, Criatura ---------------- */
export type NpcClass = 'lojista' | 'mercenario' | 'aldeao' | 'guerreiro';
export type NpcSubclass = 'ferreiro' | 'alquimista' | 'patrulheiro' | 'policial' | 'criminoso';

export interface InnateQuest {
  id: string; title: string; description: string;
  /** Condição simples e testável. */
  trigger: 'pagar' | 'conversar' | 'derrotar';
  costGold: number;
  reward: string;
}

export interface Personagem extends Living {
  kind: 'personagem';
  npcClass: NpcClass;
  subclass: NpcSubclass | null;
  innateQuest: InnateQuest;
}

export function innateQuestFor(npcClass: NpcClass, subclass: NpcSubclass | null): InnateQuest {
  if (npcClass === 'mercenario') return {
    id: 'quest_mercenario', title: 'Contratar Mercenário', trigger: 'pagar', costGold: 50,
    description: 'Pague e ele te segue e te protege.', reward: 'Seguidor protetor',
  };
  if (npcClass === 'lojista' && subclass === 'ferreiro') return {
    id: 'quest_ferreiro', title: 'Armas do Ferreiro', trigger: 'conversar', costGold: 0,
    description: 'O lojista ferreiro te dá armas e armaduras.', reward: 'Arma + armadura inicial',
  };
  if (npcClass === 'lojista') return {
    id: 'quest_lojista', title: 'Primeira Compra', trigger: 'conversar', costGold: 0,
    description: 'Conheça a loja e ganhe um item de boas-vindas.', reward: 'Item de boas-vindas',
  };
  if (npcClass === 'guerreiro') return {
    id: 'quest_guerreiro', title: 'Prova de Força', trigger: 'derrotar', costGold: 0,
    description: 'Derrote criaturas para provar seu valor.', reward: 'Respeito e XP',
  };
  return {
    id: 'quest_aldeao', title: 'Ajuda na Aldeia', trigger: 'conversar', costGold: 0,
    description: 'Ajude o aldeão e aprenda sobre a região.', reward: 'Mapa da região',
  };
}

export interface Player extends Living {
  kind: 'player';
  ownerUid: string;
  characterId: string;
  appearance: { skinTone: string; eyeColor: string; hairTone: string };
  school: 'magos' | 'guerreiros' | 'ladinos' | null;
}

export type CreatureAiState = 'habitat' | 'cacando' | 'pastando' | 'fugindo' | 'dormindo';
export interface Criatura extends Living {
  kind: 'criatura';
  species: string;
  habitat: string;
  aiState: CreatureAiState;
  /** Drops de crafting (carne, couro, madeira...). */
  craftDrops: string[];
  mountable: boolean;
}

/** Árvore é criatura com vida: dropa madeira/fruta, não se move. */
export function makeTree(element: ElementType, id: string): Criatura {
  return {
    kind: 'criatura', id, name: 'Árvore Viva', element,
    description: 'Árvore com vida; pode ser cortada para madeira.',
    spriteKey: `trees.${element}`, species: 'arvore', habitat: 'floresta',
    aiState: 'habitat', craftDrops: ['madeira', 'fruta'], mountable: false,
    stats: { vida: 80, vidaMax: 80, inteligencia: 1, forca: 2, agilidade: 0, destreza: 0 },
    age: 'adulto', relationships: [], pocket: [],
    equippedItemId: null, equippedEquipmentIds: [], money: 0,
  };
}

export const HORSE: Criatura = {
  kind: 'criatura', id: 'cavalo', name: 'Cavalo', element: 'terra',
  description: 'Criatura veloz; com sela, pode ser montado e comandado.',
  spriteKey: 'creatures.cavalo', species: 'cavalo', habitat: 'pradaria',
  aiState: 'pastando', craftDrops: ['carne', 'couro'], mountable: true,
  stats: { vida: 60, vidaMax: 60, inteligencia: 4, forca: 8, agilidade: 12, destreza: 6 },
  age: 'adulto', relationships: [], pocket: [],
  equippedItemId: null, equippedEquipmentIds: [], money: 0,
};

/** IA simples de criatura: decide o próximo estado por fome/ameaça/habitat. */
export function nextCreatureState(
  c: Criatura, ctx: { hungry: boolean; threatened: boolean; preyNearby: boolean; grassNearby: boolean },
): CreatureAiState {
  if (ctx.threatened) return 'fugindo';
  if (ctx.hungry && ctx.preyNearby) return 'cacando';
  if (ctx.hungry && ctx.grassNearby) return 'pastando';
  return 'habitat';
}
