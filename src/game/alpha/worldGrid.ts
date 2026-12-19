import type { ElementType, GameObjectBase } from './elements';

/**
 * Ambiente Alpha 1.0: o chão é o ÚNICO item 3D — grade de blocos quadrados
 * 4x4 (cabe 1 personagem), conectados, com níveis:
 * praia = 0, plano = 1, planalto = 2..10. Tudo é construído sobre ele.
 */
export const BLOCK_SIZE = 4;
export type GroundLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface GroundBlock {
  gx: number; gz: number;
  level: GroundLevel;
  element: ElementType;
}
export const blockKey = (gx: number, gz: number) => `${gx},${gz}`;
export const levelKind = (level: GroundLevel) =>
  level === 0 ? 'praia' : level === 1 ? 'plano' : 'planalto';
/** Altura do mundo (Y) do topo do bloco. */
export const blockTopY = (b: GroundBlock) => b.level * 1.2;
export const blockCenter = (b: GroundBlock) => ({
  x: b.gx * BLOCK_SIZE + BLOCK_SIZE / 2,
  z: b.gz * BLOCK_SIZE + BLOCK_SIZE / 2,
});
export function worldToBlock(x: number, z: number) {
  return { gx: Math.floor(x / BLOCK_SIZE), gz: Math.floor(z / BLOCK_SIZE) };
}
/** Só sobe/desce 1 nível por bloco vizinho sem pular/escalar. */
export const canWalkBetween = (a: GroundBlock, b: GroundBlock) =>
  Math.abs(a.level - b.level) <= 1;

export class GroundGrid {
  private blocks = new Map<string, GroundBlock>();
  set(block: GroundBlock) { this.blocks.set(blockKey(block.gx, block.gz), block); return this; }
  get(gx: number, gz: number): GroundBlock {
    return this.blocks.get(blockKey(gx, gz)) ?? { gx, gz, level: 1, element: 'terra' };
  }
  atWorld(x: number, z: number): GroundBlock {
    const { gx, gz } = worldToBlock(x, z);
    return this.get(gx, gz);
  }
  all(): GroundBlock[] { return [...this.blocks.values()]; }
  /** Gera terreno simples: praia na borda, plano, planalto no centro. */
  static generate(radius: number, element: ElementType = 'terra'): GroundGrid {
    const g = new GroundGrid();
    for (let gx = -radius; gx <= radius; gx++) {
      for (let gz = -radius; gz <= radius; gz++) {
        const d = Math.max(Math.abs(gx), Math.abs(gz));
        const level = (d >= radius ? 0 : d >= radius - 2 ? 1 : Math.min(10, 2 + (radius - d))) as GroundLevel;
        g.set({ gx, gz, level, element: level === 0 ? 'agua' : element });
      }
    }
    return g;
  }
}

/**
 * Estabelecimento: figura estática 2D; ao entrar, teleporta para um
 * interior fechado específico (casa, trem, portal, escola...).
 */
export interface Establishment extends GameObjectBase {
  kind: 'estabelecimento';
  interiorId: string;
  gx: number; gz: number;
  /** Ponto de chegada dentro do interior e de volta ao sair. */
  entry: { x: number; z: number };
  exit: { x: number; z: number };
}
export const ESTABLISHMENTS: Establishment[] = [
  { kind: 'estabelecimento', id: 'escola_inicial', name: 'Escola Inicial', element: 'luz', description: 'Onde todo player infantil começa e monta quem é.', spriteKey: 'schools.escola', interiorId: 'escola', gx: 0, gz: 0, entry: { x: 0, z: 4 }, exit: { x: 2, z: 6 } },
  { kind: 'estabelecimento', id: 'trem_pradaria', name: 'Trem da Pradaria', element: 'metal', description: 'Entre para viajar entre regiões.', spriteKey: 'schools.trem', interiorId: 'train_meadow', gx: 4, gz: 0, entry: { x: 0, z: 2 }, exit: { x: 18, z: 2 } },
  { kind: 'estabelecimento', id: 'casa_aldeao', name: 'Casa do Aldeão', element: 'madeira', description: 'Casa aconchegante da vila.', spriteKey: 'buildings.casa', interiorId: 'house', gx: -3, gz: 2, entry: { x: 0, z: 3 }, exit: { x: -10, z: 10 } },
  { kind: 'estabelecimento', id: 'portal_magma', name: 'Portal de Magma', element: 'fogo', description: 'Portal para a região de magma.', spriteKey: 'buildings.portal', interiorId: 'magma', gx: 8, gz: -4, entry: { x: 0, z: 0 }, exit: { x: 34, z: -14 } },
];
export function enterEstablishment(e: Establishment) {
  return { location: e.interiorId, x: e.entry.x, z: e.entry.z };
}
export function exitEstablishment(e: Establishment) {
  return { location: 'overworld', x: e.exit.x, z: e.exit.z };
}
