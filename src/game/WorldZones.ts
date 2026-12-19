import { COAST_END_RADIUS, COAST_START_RADIUS, REGIONS } from './WorldRegions';
import type { RegionId } from './types';

/**
 * Mundo dividido em zonas (dados do mapa novo, módulo puro).
 *
 * Cada zona tem nome, região (RegionId — spawns/save continuam os mesmos),
 * tipo de chão (`ground.*` do manifesto de arte), elemento, nível do chão
 * (0 = areia/água, 1 = grama/plano, 2..10 = pedra/planalto) e a forma
 * (círculo centro+raio ou retângulo). A UI pode importar `WORLD_ZONES`
 * para desenhar o mapa; o render usa `zoneAt`/`groundIdAt` para pintar o
 * chão por tipo e povoar cada zona com itens/props/criaturas do seu tipo.
 *
 * Prioridade = ordem do array: a primeira zona que contém o ponto vence
 * (praça e pontes por cima de tudo, mar por baixo da areia da praia, etc.).
 */

export type ZoneElement =
  | 'neutro'
  | 'planta'
  | 'terra'
  | 'fogo'
  | 'magma'
  | 'pedra'
  | 'vento'
  | 'agua'
  | 'sombra'
  | 'luz'
  | 'robotico';

export interface WorldZone {
  id: string;
  name: string;
  region: RegionId;
  /** Asset de chão do manifesto (ground.grama, ground.areia, ...). */
  groundId: string;
  element: ZoneElement;
  /** Nível do chão: 0 areia/água · 1 grama/plano · 2-10 pedra/planalto. */
  level: number;
  colorHex: string;
  centerX: number;
  centerZ: number;
  /** Círculo (com minRadius opcional p/ anéis, ex.: costa e mar). */
  radius?: number;
  minRadius?: number;
  /** Retângulo (pontes e caminhos), quando presente ignora o círculo. */
  rect?: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const M = REGIONS.meadow;
const MAG = REGIONS.magma;
const MTN = REGIONS.mountains;
const BCH = REGIONS.beach;

export const WORLD_ZONES: WorldZone[] = [
  // --- Vila da Pradaria: praça pavimentada + caminhos de terra ---
  {
    id: 'praca-vila',
    name: 'Praça da Vila',
    region: 'meadow',
    groundId: 'ground.praca',
    element: 'neutro',
    level: 1,
    colorHex: '#9a8f7d',
    centerX: 0,
    centerZ: 1,
    radius: 19.5,
  },
  {
    id: 'caminho-norte-sul',
    name: 'Caminho da Estação',
    region: 'meadow',
    groundId: 'ground.terra',
    element: 'terra',
    level: 1,
    colorHex: '#8a6a4a',
    centerX: 0,
    centerZ: 0,
    rect: { minX: -2.6, maxX: 2.6, minZ: -34, maxZ: 34 },
  },
  {
    id: 'caminho-leste-oeste',
    name: 'Caminho das Lojas',
    region: 'meadow',
    groundId: 'ground.terra',
    element: 'terra',
    level: 1,
    colorHex: '#8a6a4a',
    centerX: 0,
    centerZ: 0,
    rect: { minX: -34, maxX: 34, minZ: -2.6, maxZ: 2.6 },
  },
  // --- Pontes (sobre água e sobre a caldeira) ---
  {
    id: 'ponte-cais',
    name: 'Ponte do Cais',
    region: 'beach',
    groundId: 'ground.ponte',
    element: 'neutro',
    level: 1,
    colorHex: '#7a5a38',
    centerX: BCH.centerX,
    centerZ: BCH.centerZ + 30,
    rect: {
      minX: BCH.centerX - 3.2,
      maxX: BCH.centerX + 3.2,
      minZ: BCH.centerZ + 14,
      maxZ: BCH.centerZ + 46,
    },
  },
  {
    id: 'ponte-ferro-magma',
    name: 'Ponte de Ferro',
    region: 'magma',
    groundId: 'ground.ponte',
    element: 'fogo',
    level: 2,
    colorHex: '#5a4a42',
    centerX: MAG.centerX,
    centerZ: MAG.centerZ + 16,
    rect: {
      minX: MAG.centerX - 3.2,
      maxX: MAG.centerX + 3.2,
      minZ: MAG.centerZ + 2,
      maxZ: MAG.centerZ + 30,
    },
  },
  // --- Região de Magma: caldeira de magma dentro de pedra vulcânica ---
  {
    id: 'caldeira-magma',
    name: 'Caldeira de Magma',
    region: 'magma',
    groundId: 'ground.magma',
    element: 'magma',
    level: 2,
    colorHex: '#c2410c',
    centerX: MAG.centerX,
    centerZ: MAG.centerZ + 34,
    radius: 24,
  },
  {
    id: 'campo-vulcanico',
    name: 'Campo Vulcânico',
    region: 'magma',
    groundId: 'ground.pedra',
    element: 'fogo',
    level: 3,
    colorHex: '#4a2c26',
    centerX: MAG.centerX,
    centerZ: MAG.centerZ,
    radius: 68,
  },
  // --- Montanhas do Vento: planalto alto dentro de pedra ---
  {
    id: 'planalto-vento',
    name: 'Planalto do Vento',
    region: 'mountains',
    groundId: 'ground.planalto',
    element: 'vento',
    level: 6,
    colorHex: '#8fa3ad',
    centerX: MTN.centerX,
    centerZ: MTN.centerZ,
    radius: 34,
  },
  {
    id: 'encosta-pedra',
    name: 'Encosta de Pedra',
    region: 'mountains',
    groundId: 'ground.pedra',
    element: 'pedra',
    level: 3,
    colorHex: '#6b7a82',
    centerX: MTN.centerX,
    centerZ: MTN.centerZ,
    radius: 72,
  },
  // --- Praia de Cristal: areia nível 0 ---
  {
    id: 'praia-cristal',
    name: 'Praia de Cristal',
    region: 'beach',
    groundId: 'ground.areia',
    element: 'agua',
    level: 0,
    colorHex: '#e5cf95',
    centerX: BCH.centerX,
    centerZ: BCH.centerZ,
    radius: 46,
  },
  // --- Costa e mar (anéis ao redor do continente) ---
  {
    id: 'costa-areia',
    name: 'Costa de Areia',
    region: 'beach',
    groundId: 'ground.areia',
    element: 'agua',
    level: 0,
    colorHex: '#e8d29a',
    centerX: 0,
    centerZ: 0,
    radius: COAST_END_RADIUS,
    minRadius: COAST_START_RADIUS - 20,
  },
  {
    id: 'mar-infinito',
    name: 'Mar Infinito',
    region: 'beach',
    groundId: 'ground.agua',
    element: 'agua',
    level: 0,
    colorHex: '#1d9ece',
    centerX: 0,
    centerZ: 0,
    radius: 100_000,
    minRadius: COAST_START_RADIUS + 8,
  },
  // --- Pradaria: grama plana, o chão padrão do continente ---
  {
    id: 'pradaria',
    name: 'Pradaria',
    region: 'meadow',
    groundId: 'ground.grama',
    element: 'planta',
    level: 1,
    colorHex: '#5c9b3d',
    centerX: M.centerX,
    centerZ: M.centerZ,
    radius: 100_000,
  },
];

export function zoneContains(zone: WorldZone, x: number, z: number): boolean {
  if (zone.rect) {
    return (
      x >= zone.rect.minX && x <= zone.rect.maxX &&
      z >= zone.rect.minZ && z <= zone.rect.maxZ
    );
  }
  const d = Math.hypot(x - zone.centerX, z - zone.centerZ);
  if (zone.minRadius !== undefined && d < zone.minRadius) return false;
  return d <= (zone.radius ?? 0);
}

/** Zona (e portanto chão/elemento/nível) num ponto do overworld. */
export function zoneAt(x: number, z: number): WorldZone {
  for (const zone of WORLD_ZONES) {
    if (zoneContains(zone, x, z)) return zone;
  }
  return WORLD_ZONES[WORLD_ZONES.length - 1];
}

export function groundIdAt(x: number, z: number): string {
  return zoneAt(x, z).groundId;
}

export function groundLevelAt(x: number, z: number): number {
  return zoneAt(x, z).level;
}

export function isWaterGroundAt(x: number, z: number): boolean {
  return zoneAt(x, z).groundId === 'ground.agua';
}
