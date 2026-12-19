import type {
  BeaconColorId,
  CameraMode,
  InteriorId,
  LocationId,
  NpcDefinition,
  RegionId,
  TransportType,
} from './types';

export interface RegionDefinition {
  id: RegionId;
  name: string;
  subtitle: string;
  transport: TransportType;
  transportName: string;
  slimeName: string;
  centerX: number;
  centerZ: number;
  /** Exterior disembark spot right outside this region's 2D vehicle doorway */
  spawnX: number;
  spawnZ: number;
  spawnFacing: number;
  /** Interior pocket ID for this region's arrival vehicle */
  vehicleInteriorId: InteriorId;
  mapLeftPct: number;
  mapTopPct: number;
  accentHex: string;
  skyHex: number;
  fogHex: number;
}

export const WORLD_HALF_SIZE = 210;
export const SEA_LEVEL = -0.85;
export const COAST_START_RADIUS = 152;
export const COAST_END_RADIUS = 178;
export const SEA_TREADMILL_RADIUS = 208;
export const SEA_TREADMILL_STEP = 16;

export const PLAZA_BEACON = {
  x: 0,
  z: 7.8,
  // Colisor acompanha a base nova do Farol Silícico (pedestal ~2,7 de largura).
  radius: 1.3,
  interactRadius: 3.6,
};

export const BEACON_PALETTE: Record<
  BeaconColorId,
  { label: string; shortLabel: string; hex: string; num: number }
> = {
  cyan: { label: 'Silício Ciano', shortLabel: 'Ciano', hex: '#22d3ee', num: 0x22d3ee },
  crimson: { label: 'Carmesim Gótico', shortLabel: 'Carmesim', hex: '#ef4444', num: 0xef4444 },
  amber: { label: 'Ouro da Taverna', shortLabel: 'Âmbar', hex: '#f59e0b', num: 0xf59e0b },
  emerald: { label: 'Esmeralda Viva', shortLabel: 'Esmeralda', hex: '#34d399', num: 0x34d399 },
};

export const REGIONS: Record<RegionId, RegionDefinition> = {
  meadow: {
    id: 'meadow',
    name: 'Vila da Pradaria',
    subtitle: 'Taverna, Ferraria, Alquimista e Estação Central',
    transport: 'train',
    transportName: 'Trem da Pradaria',
    slimeName: 'Slime da Pradaria',
    centerX: 0,
    centerZ: 0,
    spawnX: 0,
    spawnZ: 0.2,
    spawnFacing: 0,
    vehicleInteriorId: 'train_meadow',
    mapLeftPct: 33,
    mapTopPct: 61,
    accentHex: '#4ead4a',
    skyHex: 0x8ecdf0,
    fogHex: 0xbce0f2,
  },
  magma: {
    id: 'magma',
    name: 'Região de Magma',
    subtitle: 'Caldeira vulcânica e ponte de ferro',
    transport: 'armored_train',
    transportName: 'Trem Blindado',
    slimeName: 'Slime de Fogo',
    centerX: 112,
    centerZ: -88,
    spawnX: 112,
    spawnZ: -87.5,
    spawnFacing: 0,
    vehicleInteriorId: 'train_magma',
    mapLeftPct: 69,
    mapTopPct: 31,
    accentHex: '#f95826',
    skyHex: 0x612b26,
    fogHex: 0x7c392c,
  },
  mountains: {
    id: 'mountains',
    name: 'Montanhas do Vento',
    subtitle: 'Picos nevados e ancoradouro celeste',
    transport: 'zeppelin',
    transportName: 'Zepelim dos Ventos',
    slimeName: 'Slime de Vento',
    centerX: -112,
    centerZ: -88,
    spawnX: -112,
    spawnZ: -87.5,
    spawnFacing: 0,
    vehicleInteriorId: 'zeppelin_mountains',
    mapLeftPct: 16,
    mapTopPct: 27,
    accentHex: '#63d2d8',
    skyHex: 0x99d0ec,
    fogHex: 0xcbe6f2,
  },
  beach: {
    id: 'beach',
    name: 'Praia de Cristal',
    subtitle: 'Areias douradas e cais oceânico',
    transport: 'ship',
    transportName: 'Navio de Cristal',
    slimeName: 'Slime de Água',
    centerX: 86,
    centerZ: 98,
    spawnX: 86,
    spawnZ: 98.5,
    spawnFacing: 0,
    vehicleInteriorId: 'ship_beach',
    mapLeftPct: 66,
    mapTopPct: 66,
    accentHex: '#22b3e3',
    skyHex: 0x70c4f0,
    fogHex: 0xb5e5f7,
  },
};

export const REGION_LIST: RegionDefinition[] = [
  REGIONS.meadow,
  REGIONS.magma,
  REGIONS.mountains,
  REGIONS.beach,
];

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
  kind:
    | 'oak_tree'
    | 'spire'
    | 'palm'
    | 'decoration'
    | 'establishment'
    | 'vehicle';
  scale: number;
  /** Asset do manifesto (decoração/estabelecimento/veículo) quando houver. */
  assetId?: string;
  /** Dica de prop p/ fallback por kind (ex.: 'crystal', 'barrel'). */
  propHint?: string;
}

export interface BoxCollider2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OverworldStructureDef {
  id: InteriorId;
  name: string;
  enterLabel: string;
  sheet: 'buildings' | 'vehicles';
  col: number;
  row: number;
  x: number;
  z: number;
  spriteW: number;
  spriteH: number;
  /** Solid 2D footprint box so players smoothly walk around the illustrated facade */
  collider: BoxCollider2D;
  /** Glowing doorway trigger right in front of the 2D painted door */
  doorX: number;
  doorZ: number;
  doorRadius: number;
  /** Where player reappears outside after exiting the interior */
  returnX: number;
  returnZ: number;
  region: RegionId;
  isVehicle: boolean;
}

/**
 * ALL overworld buildings & vehicles are hand-drawn 2D sprites on the 3D ground!
 * Stepping up to any doorway and pressing [E] teleports seamlessly into its separate Interior Pocket!
 */
export const OVERWORLD_STRUCTURES: OverworldStructureDef[] = [
  // --- Village Buildings around Pradaria Plaza ---
  {
    id: 'tavern',
    name: 'Taverna do Silício (Bar)',
    enterLabel: 'Entrar na Taverna',
    sheet: 'buildings',
    col: 0,
    row: 0,
    x: -12.5,
    z: 6.5,
    spriteW: 11.4,
    spriteH: 9.2,
    collider: { minX: -16.8, maxX: -8.2, minZ: 4.5, maxZ: 7.4 },
    doorX: -12.5,
    doorZ: 8.6,
    doorRadius: 3.1,
    returnX: -12.5,
    returnZ: 9.8,
    region: 'meadow',
    isVehicle: false,
  },
  {
    id: 'blacksmith',
    name: 'Ferraria de Hilda',
    enterLabel: 'Entrar na Ferraria',
    sheet: 'buildings',
    col: 1,
    row: 0,
    x: 12.5,
    z: 6.5,
    spriteW: 11.4,
    spriteH: 9.2,
    collider: { minX: 8.2, maxX: 16.8, minZ: 4.5, maxZ: 7.4 },
    doorX: 12.5,
    doorZ: 8.6,
    doorRadius: 3.1,
    returnX: 12.5,
    returnZ: 9.8,
    region: 'meadow',
    isVehicle: false,
  },
  {
    id: 'alchemist',
    name: 'Empório Alquímico',
    enterLabel: 'Entrar no Alquimista',
    sheet: 'buildings',
    col: 1,
    row: 1,
    x: -14.5,
    z: -7.5,
    spriteW: 10.6,
    spriteH: 8.8,
    collider: { minX: -18.5, maxX: -10.5, minZ: -9.5, maxZ: -6.6 },
    doorX: -14.5,
    doorZ: -5.4,
    doorRadius: 3.0,
    returnX: -14.5,
    returnZ: -4.2,
    region: 'meadow',
    isVehicle: false,
  },
  {
    id: 'house',
    name: 'Casa do Viajante',
    enterLabel: 'Entrar na Casa',
    sheet: 'buildings',
    col: 0,
    row: 1,
    x: 14.5,
    z: -7.5,
    spriteW: 10.4,
    spriteH: 8.6,
    collider: { minX: 10.6, maxX: 18.4, minZ: -9.5, maxZ: -6.6 },
    doorX: 14.5,
    doorZ: -5.4,
    doorRadius: 3.0,
    returnX: 14.5,
    returnZ: -4.2,
    region: 'meadow',
    isVehicle: false,
  },

  // --- 4 Regional 2D Arrival Vehicles ---
  {
    id: 'train_meadow',
    name: 'Trem da Pradaria',
    enterLabel: 'Embarcar no Trem',
    sheet: 'vehicles',
    col: 0,
    row: 0,
    x: 0,
    z: -6.5,
    spriteW: 12.2,
    spriteH: 7.8,
    collider: { minX: -5.2, maxX: 5.2, minZ: -8.3, maxZ: -5.5 },
    doorX: 0,
    doorZ: -4.1,
    doorRadius: 3.2,
    returnX: -3.2,
    returnZ: -2.2,
    region: 'meadow',
    isVehicle: true,
  },
  {
    id: 'train_magma',
    name: 'Trem Blindado',
    enterLabel: 'Embarcar no Trem Blindado',
    sheet: 'vehicles',
    col: 1,
    row: 0,
    x: 112,
    z: -94,
    spriteW: 12.4,
    spriteH: 7.8,
    collider: { minX: 106.8, maxX: 117.2, minZ: -95.8, maxZ: -93.0 },
    doorX: 112,
    doorZ: -91.6,
    doorRadius: 3.2,
    returnX: 112,
    returnZ: -89.2,
    region: 'magma',
    isVehicle: true,
  },
  {
    id: 'zeppelin_mountains',
    name: 'Zepelim dos Ventos',
    enterLabel: 'Embarcar no Zepelim',
    sheet: 'vehicles',
    col: 0,
    row: 1,
    x: -112,
    z: -94,
    spriteW: 13.0,
    spriteH: 9.2,
    collider: { minX: -117.4, maxX: -106.6, minZ: -95.8, maxZ: -93.0 },
    doorX: -112,
    doorZ: -91.6,
    doorRadius: 3.2,
    returnX: -112,
    returnZ: -89.2,
    region: 'mountains',
    isVehicle: true,
  },
  {
    id: 'ship_beach',
    name: 'Navio de Cristal',
    enterLabel: 'Embarcar no Navio',
    sheet: 'vehicles',
    col: 1,
    row: 1,
    x: 86,
    z: 92,
    spriteW: 12.8,
    spriteH: 9.2,
    collider: { minX: 80.6, maxX: 91.4, minZ: 90.2, maxZ: 93.0 },
    doorX: 86,
    doorZ: 94.6,
    doorRadius: 3.2,
    returnX: 86,
    returnZ: 96.8,
    region: 'beach',
    isVehicle: true,
  },
];

export interface InteriorDefinition {
  id: InteriorId;
  name: string;
  subtitle: string;
  exitLabel: string;
  pocketX: number;
  pocketZ: number;
  halfW: number;
  halfD: number;
  spawnX: number;
  spawnZ: number;
  exitDoorX: number;
  exitDoorZ: number;
  floorHex: number;
  wallHex: number;
  skyHex: number;
  returnRegion: RegionId;
  returnX: number;
  returnZ: number;
  isVehicle: boolean;
  hasBarCounter: boolean;
}

const INTERIOR_SPECS: Array<{
  id: InteriorId;
  name: string;
  subtitle: string;
  exitLabel: string;
  halfW: number;
  halfD: number;
  floorHex: number;
  wallHex: number;
  skyHex: number;
  hasBarCounter: boolean;
}> = [
  {
    id: 'tavern',
    name: 'Interior · Taverna do Silício',
    subtitle: 'Bar de Bram · Bebidas, Missões e Brindes Globais',
    exitLabel: 'Sair para a Vila',
    halfW: 10.5,
    halfD: 7.5,
    floorHex: 0x5c3c24,
    wallHex: 0x2c1b15,
    skyHex: 0x1b1210,
    hasBarCounter: true,
  },
  {
    id: 'blacksmith',
    name: 'Interior · Ferraria de Hilda',
    subtitle: 'Forja de Armas Silícicas e Armaduras Góticas',
    exitLabel: 'Sair para a Vila',
    halfW: 9.0,
    halfD: 7.0,
    floorHex: 0x3b3736,
    wallHex: 0x261d1c,
    skyHex: 0x191314,
    hasBarCounter: false,
  },
  {
    id: 'alchemist',
    name: 'Interior · Empório Alquímico',
    subtitle: 'Elixires, Cajados e Segredos da Era do Silício',
    exitLabel: 'Sair para a Vila',
    halfW: 9.0,
    halfD: 7.0,
    floorHex: 0x343144,
    wallHex: 0x1e1a2e,
    skyHex: 0x131120,
    hasBarCounter: false,
  },
  {
    id: 'house',
    name: 'Interior · Casa do Viajante',
    subtitle: 'Abrigo acolhedor para descansar',
    exitLabel: 'Sair para a Vila',
    halfW: 8.5,
    halfD: 6.5,
    floorHex: 0x6a492e,
    wallHex: 0x35251a,
    skyHex: 0x1d1612,
    hasBarCounter: false,
  },
  {
    id: 'train_meadow',
    name: 'Vagão · Trem da Pradaria',
    subtitle: 'Estação da Vila da Pradaria · Desembarque pela porta',
    exitLabel: 'Desembarcar na Pradaria',
    halfW: 9.5,
    halfD: 5.5,
    floorHex: 0x5a3e28,
    wallHex: 0x2f201a,
    skyHex: 0x181316,
    hasBarCounter: false,
  },
  {
    id: 'train_magma',
    name: 'Vagão · Trem Blindado',
    subtitle: 'Estação Vulcânica · Desembarque na Região de Magma',
    exitLabel: 'Desembarcar no Magma',
    halfW: 9.5,
    halfD: 5.5,
    floorHex: 0x3f3230,
    wallHex: 0x281918,
    skyHex: 0x1c1010,
    hasBarCounter: false,
  },
  {
    id: 'zeppelin_mountains',
    name: 'Cabine · Zepelim dos Ventos',
    subtitle: 'Ancoradouro Celeste · Desembarque nas Montanhas',
    exitLabel: 'Desembarcar nas Montanhas',
    halfW: 9.5,
    halfD: 5.8,
    floorHex: 0x684b31,
    wallHex: 0x29323d,
    skyHex: 0x161f29,
    hasBarCounter: false,
  },
  {
    id: 'ship_beach',
    name: 'Convés · Navio de Cristal',
    subtitle: 'Cais da Praia · Desembarque na Praia de Cristal',
    exitLabel: 'Desembarcar na Praia',
    halfW: 9.5,
    halfD: 6.0,
    floorHex: 0x735234,
    wallHex: 0x233342,
    skyHex: 0x13202c,
    hasBarCounter: false,
  },
];

export const INTERIORS: Record<InteriorId, InteriorDefinition> = (() => {
  const map = {} as Record<InteriorId, InteriorDefinition>;
  INTERIOR_SPECS.forEach((spec, idx) => {
    const struct = OVERWORLD_STRUCTURES.find((s) => s.id === spec.id)!;
    const pocketX = 1200 + idx * 140;
    const pocketZ = 0;
    map[spec.id] = {
      ...spec,
      pocketX,
      pocketZ,
      spawnX: pocketX,
      spawnZ: pocketZ + spec.halfD - 2.6,
      exitDoorX: pocketX,
      exitDoorZ: pocketZ + spec.halfD - 0.9,
      returnRegion: struct.region,
      returnX: struct.returnX,
      returnZ: struct.returnZ,
      isVehicle: struct.isVehicle,
    };
  });
  return map;
})();

export const INTERIOR_LIST: InteriorDefinition[] = Object.values(INTERIORS);

/**
 * Interactive 2D Chibi NPCs — EVERY NPC holds a 100% hand-locked 2D item!
 */
export const WORLD_NPCS: NpcDefinition[] = [
  {
    id: 'bram_tavern',
    name: 'Bram',
    title: 'Taverneiro',
    role: 'barkeep',
    npcClass: 'lojista',
    location: 'tavern',
    x: INTERIORS.tavern.pocketX,
    z: INTERIORS.tavern.pocketZ - 2.6,
    heldItem: 'mead_mug',
    greeting:
      'Bem-vindo à Taverna do Silício! Quer um Hidromel gelado, pagar uma rodada pro servidor inteiro ou aceitar uma caçada?',
    loreLine:
      'Dizem que os nanorrobôs antigos ainda brilham no Farol da praça lá fora.',
  },
  {
    id: 'hilda_smith',
    name: 'Hilda',
    title: 'Ferreira Gótica',
    role: 'blacksmith',
    npcClass: 'lojista',
    subclass: 'ferreiro',
    location: 'blacksmith',
    x: INTERIORS.blacksmith.pocketX,
    z: INTERIORS.blacksmith.pocketZ - 2.4,
    heldItem: 'forge_hammer',
    greeting:
      'Aço escuro e silício puro! Se quiser sobreviver aos slimes de magma, equipe uma lâmina ou armadura de verdade.',
    loreLine:
      'Forjei meu martelo com placas de servidores ancestrais que caíram do céu.',
  },
  {
    id: 'orin_alchemist',
    name: 'Mestre Orin',
    title: 'Alquimista Silícico',
    role: 'alchemist',
    npcClass: 'lojista',
    subclass: 'alquimista',
    location: 'alchemist',
    x: INTERIORS.alchemist.pocketX,
    z: INTERIORS.alchemist.pocketZ - 2.4,
    heldItem: 'health_potion',
    greeting:
      'A magia que chamam de alquimia nada mais é que nanotecnologia esquecida. Precisa de poções ou um cajado?',
    loreLine:
      'Cada jogador que pulsa o Farol Silícico altera a ressonância de todo o continente.',
  },
  {
    id: 'vargas_village',
    name: 'Vargas',
    title: 'Condutor e Mercenário',
    role: 'conductor',
    npcClass: 'mercenario',
    subclass: 'patrulheiro',
    location: 'overworld',
    x: 5.4,
    z: -3.0,
    heldItem: 'silicon_staff',
    greeting:
      'Todos os trens, zepelim e navios estão operando! Quer embarcar para outra região do continente?',
    loreLine:
      'A vila é ponto de encontro de todos os viajantes conectados no mundo.',
  },
  {
    id: 'vargas_train_meadow',
    name: 'Vargas',
    title: 'Condutor do Trem',
    role: 'conductor',
    location: 'train_meadow',
    x: INTERIORS.train_meadow.pocketX - 2.4,
    z: INTERIORS.train_meadow.pocketZ - 1.4,
    heldItem: 'gothic_sword',
    greeting:
      'Chegamos à Vila da Pradaria! Saia pela porta iluminada ao sul para desembarcar, ou escolha outro destino no mapa.',
    loreLine: 'A Taverna de Bram e a Ferraria de Hilda ficam logo na praça central.',
  },
  {
    id: 'vargas_train_magma',
    name: 'Vargas',
    title: 'Condutor Blindado',
    role: 'conductor',
    location: 'train_magma',
    x: INTERIORS.train_magma.pocketX - 2.4,
    z: INTERIORS.train_magma.pocketZ - 1.4,
    heldItem: 'gothic_sword',
    greeting:
      'Chegamos à Região de Magma! Cuidado com os Slimes de Fogo lá fora — ou viaje de volta pelo Mapa do Mundo.',
    loreLine: 'As torres de obsidiana pulsam com calor vulcânico.',
  },
  {
    id: 'vargas_zeppelin',
    name: 'Vargas',
    title: 'Piloto do Zepelim',
    role: 'conductor',
    location: 'zeppelin_mountains',
    x: INTERIORS.zeppelin_mountains.pocketX - 2.4,
    z: INTERIORS.zeppelin_mountains.pocketZ - 1.4,
    heldItem: 'silicon_staff',
    greeting:
      'Ancorados nas Montanhas do Vento! Desembarque pela escotilha ao sul ou abra o Mapa do Mundo.',
    loreLine: 'Os Slimes de Vento saltam alto entre os pinheiros nevados.',
  },
  {
    id: 'vargas_ship',
    name: 'Vargas',
    title: 'Capitão do Navio',
    role: 'conductor',
    location: 'ship_beach',
    x: INTERIORS.ship_beach.pocketX - 2.4,
    z: INTERIORS.ship_beach.pocketZ - 1.4,
    heldItem: 'gothic_sword',
    greeting:
      'Atracamos na Praia de Cristal! Desembarque pela prancha ao sul e explore o Mar Infinito sem limites.',
    loreLine: 'Quem nada além da costa descobre o oceano eterno.',
  },
  // --- Grande atualização: NPCs novos na praça (arte npc.velha / npc.mago) ---
  {
    id: 'velha_praca',
    name: 'Dona Morte',
    title: 'Velha da Praça',
    role: 'elder',
    location: 'overworld',
    x: -6.2,
    z: 12.4,
    heldItem: 'health_potion',
    greeting:
      'Chega mais, criança. Já vi esse continente nascer três vezes — e os slimes sempre voltam.',
    loreLine: 'Quem bate em velha na praça apanha de volta, viu? E eu revivo rapidinho.',
  },
  {
    id: 'mago_praca',
    name: 'Mago Silício',
    title: 'Mago Errante',
    role: 'mage',
    location: 'overworld',
    x: 7.1,
    z: 13.2,
    heldItem: 'silicon_staff',
    greeting:
      'O circuito vermelho pulsa sob a praça. Aperte C e veja o mundo de cima, como os antigos viam.',
    loreLine: 'Cada região guarda um elemento: fogo, pedra, água... e sombra na pradaria.',
  },
];

/**
 * Deterministic 2D nature props around the 4 biomes (kept clear of the central Meadow Village plaza!).
 */
export const WORLD_CIRCLE_OBSTACLES: CircleObstacle[] = (() => {
  const list: CircleObstacle[] = [];

  // 14 Meadow 2D Emerald Oak Trees outside the Village Plaza (dist >= 27)
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + 0.22;
    const dist = 28 + (i % 3) * 14;
    const x = REGIONS.meadow.centerX + Math.cos(ang) * dist;
    const z = REGIONS.meadow.centerZ + Math.sin(ang) * dist;
    list.push({
      x,
      z,
      radius: 0.95,
      kind: 'oak_tree',
      scale: 0.95 + (i % 3) * 0.18,
    });
  }

  // 10 Mountain 2D Pine/Oak Trees
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + 0.4;
    const dist = 22 + (i % 3) * 14;
    const x = REGIONS.mountains.centerX + Math.cos(ang) * dist;
    const z = REGIONS.mountains.centerZ + Math.sin(ang) * dist;
    list.push({
      x,
      z,
      radius: 0.95,
      kind: 'oak_tree',
      scale: 1.0 + (i % 3) * 0.22,
    });
  }

  // 10 Magma 2D Obsidian Spires
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + 0.18;
    const dist = 22 + (i % 3) * 14;
    const x = REGIONS.magma.centerX + Math.cos(ang) * dist;
    const z = REGIONS.magma.centerZ + Math.sin(ang) * dist;
    const sc = 0.95 + (i % 3) * 0.25;
    list.push({
      x,
      z,
      radius: sc * 1.35,
      kind: 'spire',
      scale: sc,
    });
  }

  // 10 Beach 2D Coastal Palm Trees
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 1.55 - 2.35;
    const dist = 20 + (i % 3) * 10;
    const x = REGIONS.beach.centerX + Math.cos(ang) * dist;
    const z = REGIONS.beach.centerZ + Math.sin(ang) * dist;
    list.push({
      x,
      z,
      radius: 0.72,
      kind: 'palm',
      scale: 0.95 + (i % 2) * 0.15,
    });
  }

  // --- Grande atualização: estabelecimentos decorativos + props por região ---
  // (sprites novos do manifesto; sólidos via círculo, sem interior)
  const decor: CircleObstacle[] = [
    // Vila: estábulo a leste da praça
    { x: 24, z: 12, radius: 3.4, kind: 'establishment', scale: 1, assetId: 'establishment.estabulo' },
    // Montanhas: torre do vento
    { x: REGIONS.mountains.centerX - 18, z: REGIONS.mountains.centerZ + 10, radius: 3.0, kind: 'establishment', scale: 1.15, assetId: 'establishment.torre' },
    // Magma: forja vulcânica extra
    { x: REGIONS.magma.centerX + 18, z: REGIONS.magma.centerZ + 8, radius: 3.2, kind: 'establishment', scale: 1, assetId: 'establishment.forja' },
    // Praia: barraca do cais + barco encalhado
    { x: REGIONS.beach.centerX - 14, z: REGIONS.beach.centerZ + 8, radius: 2.6, kind: 'establishment', scale: 0.9, assetId: 'establishment.barraca' },
    { x: REGIONS.beach.centerX + 16, z: REGIONS.beach.centerZ + 16, radius: 2.8, kind: 'vehicle', scale: 0.85, assetId: 'vehicle.barco' },
    // Pradaria distante: castelo em ruínas (marco do mapa novo)
    { x: -52, z: 44, radius: 4.2, kind: 'establishment', scale: 1.35, assetId: 'establishment.castelo' },
  ];
  list.push(...decor);

  // Decorações por tipo de região: cristais no magma, pedras nas montanhas,
  // barris na vila, conchas/cristais na praia.
  const propSpots: Array<{ hint: string; cx: number; cz: number; n: number; r0: number }> = [
    { hint: 'crystal', cx: REGIONS.magma.centerX, cz: REGIONS.magma.centerZ, n: 6, r0: 18 },
    { hint: 'rock', cx: REGIONS.mountains.centerX, cz: REGIONS.mountains.centerZ, n: 6, r0: 16 },
    { hint: 'barrel', cx: 0, cz: 0, n: 5, r0: 21 },
    { hint: 'crystal', cx: REGIONS.beach.centerX, cz: REGIONS.beach.centerZ, n: 5, r0: 15 },
  ];
  for (const spot of propSpots) {
    for (let i = 0; i < spot.n; i++) {
      const ang = (i / spot.n) * Math.PI * 2 + spot.r0 * 0.13;
      const dist = spot.r0 + (i % 3) * 7;
      list.push({
        x: spot.cx + Math.cos(ang) * dist,
        z: spot.cz + Math.sin(ang) * dist,
        radius: 0.7,
        kind: 'decoration',
        scale: 0.8 + (i % 3) * 0.2,
        propHint: spot.hint,
      });
    }
  }

  return list;
})();

export function getInteriorForRegion(regionId: RegionId): InteriorId {
  return REGIONS[regionId]?.vehicleInteriorId ?? 'train_meadow';
}

export function getLocationLabel(
  location: LocationId,
  region: RegionId,
  inSea: boolean,
): string {
  if (location !== 'overworld') {
    return INTERIORS[location].name;
  }
  if (inSea) return 'Mar Infinito';
  return REGIONS[region].name;
}

export function cameraModeFromDistance(dist: number): CameraMode {
  if (dist <= 2.75) return 'first';
  if (dist >= 16.5) return 'tactical';
  return 'third';
}

export function detectRegionAt(x: number, z: number): RegionId {
  let closest: RegionId = 'meadow';
  let minD2 = Infinity;
  for (const r of REGION_LIST) {
    const dx = x - r.centerX;
    const dz = z - r.centerZ;
    const bias = r.id === 'meadow' ? 0.85 : 1.0;
    const d2 = (dx * dx + dz * dz) * bias;
    if (d2 < minD2) {
      minD2 = d2;
      closest = r.id;
    }
  }
  return closest;
}

export function baseTerrainHeightAt(x: number, z: number): number {
  let hubFlatten = 1;
  for (const r of REGION_LIST) {
    const d = Math.hypot(x - r.centerX, z - r.centerZ);
    const flatRad = r.id === 'meadow' ? 24 : 16;
    const localFlat = Math.max(0, Math.min(1, (d - flatRad) / 18));
    hubFlatten = Math.min(hubFlatten, localFlat);
  }

  const rolling =
    (Math.sin(x * 0.032) * Math.cos(z * 0.028) * 2.1 +
      Math.sin((x + z) * 0.019) * 1.35) *
    hubFlatten;

  const mDist = Math.hypot(x - REGIONS.mountains.centerX, z - REGIONS.mountains.centerZ);
  const mountainPlateau = Math.max(0, 1 - mDist / 85) * 4.5;

  const bDist = Math.hypot(x - REGIONS.beach.centerX, z - REGIONS.beach.centerZ);
  const beachFlat = bDist < 42 ? -0.35 : 0;

  const landHeight = Math.max(0.18, rolling + mountainPlateau + beachFlat + 0.65);

  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter <= COAST_START_RADIUS) {
    return landHeight;
  }
  const t = Math.min(
    1,
    (distFromCenter - COAST_START_RADIUS) / (COAST_END_RADIUS - COAST_START_RADIUS),
  );
  const smoothT = t * t * (3 - 2 * t);
  const seaFloor = SEA_LEVEL - 2.4;
  return landHeight * (1 - smoothT) + seaFloor * smoothT;
}

export function groundHeightAt(x: number, z: number): number {
  const terrainY = baseTerrainHeightAt(x, z);
  const swimSurface = SEA_LEVEL - 0.12;
  return Math.max(terrainY, swimSurface);
}

export function groundHeightForLocation(
  x: number,
  z: number,
  location: LocationId = 'overworld',
): number {
  if (location !== 'overworld') return 0;
  return groundHeightAt(x, z);
}

export function isInInfiniteSea(
  x: number,
  z: number,
  location: LocationId = 'overworld',
): boolean {
  if (location !== 'overworld') return false;
  return baseTerrainHeightAt(x, z) < SEA_LEVEL - 0.15;
}

export function isInsideArrivalVehicle(
  location: LocationId,
): { inVehicle: boolean; label: string } {
  if (location !== 'overworld') {
    const def = INTERIORS[location];
    if (def.isVehicle) {
      return { inVehicle: true, label: def.name };
    }
  }
  return { inVehicle: false, label: '' };
}

function pushOutOfBox(
  rx: number,
  rz: number,
  box: BoxCollider2D,
  playerRadius: number,
): { x: number; z: number; hit: boolean } {
  const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
  const dx = rx - closestX;
  const dz = rz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= playerRadius * playerRadius) {
    return { x: rx, z: rz, hit: false };
  }
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = playerRadius - dist;
    return {
      x: rx + (dx / dist) * push,
      z: rz + (dz / dist) * push,
      hit: true,
    };
  }
  const dLeft = Math.abs(rx - box.minX);
  const dRight = Math.abs(box.maxX - rx);
  const dTop = Math.abs(rz - box.minZ);
  const dBottom = Math.abs(box.maxZ - rz);
  const m = Math.min(dLeft, dRight, dTop, dBottom);
  if (m === dLeft) return { x: box.minX - playerRadius, z: rz, hit: true };
  if (m === dRight) return { x: box.maxX + playerRadius, z: rz, hit: true };
  if (m === dTop) return { x: rx, z: box.minZ - playerRadius, hit: true };
  return { x: rx, z: box.maxZ + playerRadius, hit: true };
}

export function resolveWorldCollisions(
  x: number,
  z: number,
  playerRadius = 0.52,
): { x: number; z: number; collided: boolean } {
  let rx = x;
  let rz = z;
  let collided = false;

  for (let pass = 0; pass < 2; pass++) {
    // 1. All 2D Overworld Buildings & Vehicles solid footprints
    for (const st of OVERWORLD_STRUCTURES) {
      const res = pushOutOfBox(rx, rz, st.collider, playerRadius);
      rx = res.x;
      rz = res.z;
      if (res.hit) collided = true;
    }

    // 2. Plaza Silicon Beacon pedestal
    {
      const dx = rx - PLAZA_BEACON.x;
      const dz = rz - PLAZA_BEACON.z;
      const minDist = PLAZA_BEACON.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        collided = true;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          rx += (dx / dist) * (minDist - dist);
          rz += (dz / dist) * (minDist - dist);
        } else {
          rz += minDist;
        }
      }
    }

    // 3. Solid 2D nature props (oak trees, obsidian spires, palm trunks)
    for (const obs of WORLD_CIRCLE_OBSTACLES) {
      const dx = rx - obs.x;
      const dz = rz - obs.z;
      const minDist = obs.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        collided = true;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += minDist;
        }
      }
    }
  }

  return { x: rx, z: rz, collided };
}

export function resolveCollisionsForLocation(
  x: number,
  z: number,
  location: LocationId = 'overworld',
  playerRadius = 0.52,
): { x: number; z: number; collided: boolean } {
  if (location === 'overworld') {
    return resolveWorldCollisions(x, z, playerRadius);
  }

  const room = INTERIORS[location];
  let rx = x;
  let rz = z;
  let collided = false;

  const minX = room.pocketX - room.halfW + 0.85;
  const maxX = room.pocketX + room.halfW - 0.85;
  const minZ = room.pocketZ - room.halfD + 0.85;
  const maxZ = room.pocketZ + room.halfD - 0.85;

  if (rx < minX) {
    rx = minX;
    collided = true;
  } else if (rx > maxX) {
    rx = maxX;
    collided = true;
  }
  if (rz < minZ) {
    rz = minZ;
    collided = true;
  } else if (rz > maxZ) {
    rz = maxZ;
    collided = true;
  }

  // Keep player cleanly in front of the Tavern 2D Bar Counter!
  if (room.hasBarCounter) {
    const barBox: BoxCollider2D = {
      minX: room.pocketX - 4.4,
      maxX: room.pocketX + 4.4,
      minZ: room.pocketZ - 4.5,
      maxZ: room.pocketZ - 1.25,
    };
    const res = pushOutOfBox(rx, rz, barBox, playerRadius);
    rx = res.x;
    rz = res.z;
    if (res.hit) collided = true;
  }

  return { x: rx, z: rz, collided };
}

export interface NearbyPortalInfo {
  id: string;
  targetLocation: LocationId;
  targetX: number;
  targetZ: number;
  targetRegion: RegionId;
  label: string;
  sublabel: string;
}

export function findNearbyPortal(
  x: number,
  z: number,
  location: LocationId,
): NearbyPortalInfo | null {
  if (location === 'overworld') {
    let best: NearbyPortalInfo | null = null;
    let bestD = Infinity;
    for (const st of OVERWORLD_STRUCTURES) {
      const d = Math.hypot(x - st.doorX, z - st.doorZ);
      if (d <= st.doorRadius && d < bestD) {
        bestD = d;
        const interior = INTERIORS[st.id];
        best = {
          id: `enter_${st.id}`,
          targetLocation: st.id,
          targetX: interior.spawnX,
          targetZ: interior.spawnZ,
          targetRegion: st.region,
          label: st.enterLabel,
          sublabel: st.name,
        };
      }
    }
    return best;
  }

  const room = INTERIORS[location];
  const d = Math.hypot(x - room.exitDoorX, z - room.exitDoorZ);
  if (d <= 3.1) {
    return {
      id: `exit_${room.id}`,
      targetLocation: 'overworld',
      targetX: room.returnX,
      targetZ: room.returnZ,
      targetRegion: room.returnRegion,
      label: room.exitLabel,
      sublabel: REGIONS[room.returnRegion].name,
    };
  }
  return null;
}

export function findNearbyNpc(
  x: number,
  z: number,
  location: LocationId,
): NpcDefinition | null {
  let best: NpcDefinition | null = null;
  let bestD = Infinity;
  for (const npc of WORLD_NPCS) {
    if (npc.location !== location) continue;
    const reach = npc.role === 'barkeep' ? 4.4 : 3.4;
    const d = Math.hypot(x - npc.x, z - npc.z);
    if (d <= reach && d < bestD) {
      bestD = d;
      best = npc;
    }
  }
  return best;
}

export function isNearPlazaBeacon(
  x: number,
  z: number,
  location: LocationId,
): boolean {
  if (location !== 'overworld') return false;
  return Math.hypot(x - PLAZA_BEACON.x, z - PLAZA_BEACON.z) <= PLAZA_BEACON.interactRadius;
}

export function applyInfiniteSeaTreadmill(
  x: number,
  z: number,
  thresholdRadius = SEA_TREADMILL_RADIUS,
  wrapStep = SEA_TREADMILL_STEP,
): { x: number; z: number; wrapDx: number; wrapDz: number } {
  const dist = Math.hypot(x, z);
  if (dist <= thresholdRadius) {
    return { x, z, wrapDx: 0, wrapDz: 0 };
  }
  const dirX = x / dist;
  const dirZ = z / dist;
  const stepX = Math.round(dirX * wrapStep);
  const stepZ = Math.round(dirZ * wrapStep);
  const wrapDx = -stepX;
  const wrapDz = -stepZ;
  return {
    x: x + wrapDx,
    z: z + wrapDz,
    wrapDx,
    wrapDz,
  };
}
