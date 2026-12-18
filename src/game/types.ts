export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type CastleZone = 'exterior' | 'bridge' | 'courtyard' | 'library' | 'secret' | 'throne';

export type AbilityId =
  | 'enxame'
  | 'ruptura'
  | 'escudo'
  | 'distorcao'
  | 'sobrecarga'
  | 'reconstrucao';

export interface AbilityDef {
  id: AbilityId;
  name: string;
  subtitle: string;
  description: string;
  mpCost: number;
  cooldown: number;
  accent: string;
  icon: 'swarm' | 'rupture' | 'shield' | 'warp' | 'overdrive' | 'reconstruct';
}

export type ItemCategory = 'consumable' | 'weapon' | 'armor' | 'relic' | 'key';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  rarity: 'comum' | 'raro' | 'epico' | 'lendario';
  atkBonus?: number;
  defBonus?: number;
  hpBonus?: number;
  mpBonus?: number;
  healHp?: number;
  healMp?: number;
  icon: 'hp_potion' | 'mp_potion' | 'nano_shard' | 'key' | 'sword' | 'armor' | 'relic';
}

export interface QuestStep {
  id: number;
  title: string;
  objective: string;
  zoneHint: string;
}

export interface RegionInfo {
  id: string;
  name: string;
  subtitle: string;
  status: 'jogavel' | 'em_expansao';
  threat: string;
  enemies: string[];
  resources: string[];
  lore: string;
  accent: string;
}

export interface DialogueChoice {
  label: string;
  nextNodeId: string | null;
  action?: 'advance_quest' | 'heal_full' | 'grant_potion' | 'unlock_hint' | 'teleport_throne';
}

export interface DialogueNode {
  id: string;
  speaker: string;
  role: string;
  text: string;
  choices: DialogueChoice[];
}

export type EnemyArchetype = 'sentinel' | 'technomancer' | 'charger' | 'boss_malakor';

export interface FloatingDamage {
  id: number;
  x: number;
  y: number;
  amount: string;
  kind: 'normal' | 'crit' | 'magic' | 'heal' | 'parry' | 'player_hit';
  age: number;
}

export type AncestryId = 'human' | 'siliconborn' | 'voidtouched' | 'crimsonblood';
export interface ParentChoice { name: string; ancestry: AncestryId; }
export interface CharacterHeritage {
 father: ParentChoice; mother: ParentChoice; ancestry: AncestryId; traits: string[];
 bonuses: { vitality: number; attack: number; defense: number; ether: number };
}
export const ANCESTRIES: Record<AncestryId, { name: string; description: string; traits: string[]; bonuses: CharacterHeritage['bonuses'] }> = {
 human: { name:'Humano', description:'Versátil e resiliente, adaptável às artes antigas e à tecnologia.', traits:['Adaptabilidade','Vontade férrea'], bonuses:{vitality:12,attack:2,defense:2,ether:0}},
 siliconborn: { name:'Nascido do Silício', description:'Carne atravessada por cristais vivos e circuitos arcanos.', traits:['Núcleo cristalino','Mente sintética'], bonuses:{vitality:0,attack:5,defense:3,ether:18}},
 voidtouched: { name:'Tocado pelo Vazio', description:'Linhagem alterada pela energia entre dimensões.', traits:['Visão do além','Fluxo abissal'], bonuses:{vitality:-8,attack:3,defense:0,ether:30}},
 crimsonblood: { name:'Sangue Carmesim', description:'Descendentes dos antigos guardiões da Lua de Sangue.', traits:['Sangue fervente','Pele de guerra'], bonuses:{vitality:28,attack:4,defense:4,ether:-8}},
};

export interface SaveGameData {
  slotId: string;
  slotName: string;
  heritage?: CharacterHeritage;
  region: string;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  gold: number;
  playTimeSec: number;
  posX: number;
  posY: number;
  posZ: number;
  equippedWeapon: string;
  equippedArmor: string;
  equippedRelic: string;
  activeAbilities: AbilityId[];
  unlockedAbilities: AbilityId[];
  inventory: Record<string, number>;
  questStage: number;
  secretFound: boolean;
  bossDefeated: boolean;
  dragonUnlocked: boolean;
  savedAt: number;
  source?: 'local' | 'cloud';
}

export interface MinimapEntity {
  x: number;
  z: number;
  type: 'enemy' | 'boss' | 'npc' | 'chest' | 'secret';
}

export type MusicMood = 'title' | 'exterior' | 'castle' | 'combat' | 'boss' | 'calm';

export interface HudSnapshot {
  screen: GameScreenState;
  victory: boolean;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  ghostHp: number;
  mp: number;
  maxMp: number;
  stamina: number;
  maxStamina: number;
  gold: number;
  comboCount: number;
  zone: CastleZone;
  zoneLabel: string;
  questTitle: string;
  questObjective: string;
  questStage: number;
  questCompleted: boolean;
  activeAbilities: AbilityId[];
  abilityCooldowns: Record<AbilityId, number>;
  shieldActive: boolean;
  overdriveActive: boolean;
  dragonUnlocked: boolean;
  dragonMounted: boolean;
  inventory: Record<string, number>;
  equippedWeapon: string;
  equippedArmor: string;
  equippedRelic: string;
  interactPrompt: string | null;
  activeDialogue: DialogueNode | null;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapEntities: MinimapEntity[];
  floatingDamages: FloatingDamage[];
  toastMessage: string | null;
  musicMood: MusicMood;
  musicTrackLabel: string;
  muted: boolean;
  playTimeSec: number;
  enemiesDefeated: number;
  damageTaken: number;
  secretFound: boolean;
  bossDefeated: boolean;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  enxame: {
    id: 'enxame',
    name: 'Enxame',
    subtitle: 'Ataque de Nanorrobôs',
    description: 'Libera uma nuvem de nanorrobôs silícicos que rastreiam e dilaceram inimigos próximos.',
    mpCost: 45,
    cooldown: 4.5,
    accent: '#ef4444',
    icon: 'swarm',
  },
  ruptura: {
    id: 'ruptura',
    name: 'Ruptura',
    subtitle: 'Desestabilização Molecular',
    description: 'Cria uma onda de choque gravitacional-silícica que desestabiliza a matéria em área.',
    mpCost: 70,
    cooldown: 7.0,
    accent: '#a855f7',
    icon: 'rupture',
  },
  escudo: {
    id: 'escudo',
    name: 'Escudo',
    subtitle: 'Barreira Energética',
    description: 'Ativa uma matriz hexagonal de silício que reduz 65% do dano recebido por 6 segundos.',
    mpCost: 55,
    cooldown: 10.0,
    accent: '#06b6d4',
    icon: 'shield',
  },
  distorcao: {
    id: 'distorcao',
    name: 'Distorção',
    subtitle: 'Deslocamento Espacial',
    description: 'Dobra o espaço instantaneamente para frente, atravessando ataques e ferindo alvos na rota.',
    mpCost: 40,
    cooldown: 5.0,
    accent: '#dc2626',
    icon: 'warp',
  },
  sobrecarga: {
    id: 'sobrecarga',
    name: 'Sobrecarga',
    subtitle: 'Amplificação Sináptica',
    description: 'Sobrecarrega os implantes ancestrais, elevando dano em +45% e velocidade em +30% por 8s.',
    mpCost: 80,
    cooldown: 14.0,
    accent: '#f59e0b',
    icon: 'overdrive',
  },
  reconstrucao: {
    id: 'reconstrucao',
    name: 'Reconstrução',
    subtitle: 'Recuperação Biológica',
    description: 'Nanorrobôs médicos reconstroem tecidos feridos, restaurando 35% do HP máximo.',
    mpCost: 75,
    cooldown: 12.0,
    accent: '#10b981',
    icon: 'reconstruct',
  },
};

export const WORLD_REGIONS: RegionInfo[] = [
  {
    id: 'imperio_carmesim',
    name: 'Império Carmesim',
    subtitle: 'O Castelo Carmesim & A Torre Arcana',
    status: 'jogavel',
    threat: 'Nível 1 – 15',
    enemies: ['Sentinela de Ferro', 'Tecnomante do Vazio', 'Cavaleiro Corrompido', 'Arconte Malakor'],
    resources: ['Silício Bruto', 'Fragmento de Éter', 'Aço Carmesim'],
    lore: 'Ergue-se sob a Lua de Sangue onde antigas catedrais de pedra foram fundidas a reatores orbitais de silício. O Castelo Carmesim guarda o primeiro núcleo corrompido.',
    accent: '#dc2626',
  },
  {
    id: 'floresta_silicica',
    name: 'Floresta Silícica',
    subtitle: 'Bosques Cristalinos de Fibra Ótica',
    status: 'em_expansao',
    threat: 'Nível 16 – 24',
    enemies: ['Lobo Quântico', 'Druida de Quartzo', 'Ent Metálico'],
    resources: ['Seiva Luminescente', 'Cristal de Fibra'],
    lore: 'Árvores colossais absorveram nanorrobôs atmosféricos por milênios, crescendo folhas translúcidas que pulsam em ciano sob o nevoeiro violeta.',
    accent: '#06b6d4',
  },
  {
    id: 'abismo_industrial',
    name: 'Abismo Industrial',
    subtitle: 'Fornalhas Subterrâneas da Velha Era',
    status: 'em_expansao',
    threat: 'Nível 25 – 34',
    enemies: ['Autômato Fundidor', 'Espectro de Escória', 'Colosso da Caldeira'],
    resources: ['Núcleo Térmico', 'Liga Negra'],
    lore: 'Fábricas colossais afundadas na crosta onde a Grande Corrupção nasceu. O metal derretido ainda corre como rios profanos.',
    accent: '#f97316',
  },
  {
    id: 'catedral_vazio',
    name: 'Catedral do Vazio',
    subtitle: 'Santuário da Ordem do Silício',
    status: 'em_expansao',
    threat: 'Nível 35 – 44',
    enemies: ['Inquisidor de Dados', 'Serafim Corrompido'],
    resources: ['Relíquia de Código', 'Incenso Binário'],
    lore: 'Sacerdotes cegos veneram servidores antigos como oráculos divinos, cantando liturgias em linguagem de máquina.',
    accent: '#a855f7',
  },
  {
    id: 'terras_mortas',
    name: 'Terras Mortas',
    subtitle: 'Deserto de Cinza Vitrificada',
    status: 'em_expansao',
    threat: 'Nível 45 – 55',
    enemies: ['Nômade Cinzento', 'Leviatã de Areia'],
    resources: ['Vidro de Impacto', 'Osso Silícico'],
    lore: 'Planícies queimadas onde a tempestade de nanorrobôs devorou cidades inteiras, deixando monumentos partidos ao meio.',
    accent: '#78716c',
  },
  {
    id: 'cidade_eter',
    name: 'Cidade de Éter',
    subtitle: 'Cidadela Orbital Suspensa',
    status: 'em_expansao',
    threat: 'Nível 56 – 70',
    enemies: ['Guardião Astral', 'Soberano do Silício'],
    resources: ['Éter Puro', 'Coração Quântico'],
    lore: 'A última metrópole flutuante acima das nuvens rubras, mantida no céu por anéis gravitacionais que desafiam a decadência do mundo.',
    accent: '#38bdf8',
  },
];
