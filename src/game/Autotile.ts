/**
 * Autotile 3x3 — padrão 3x3 de tilesets (docs/TILESET_3X3.md).
 *
 * Todo terreno é uma grade 3x3 de tiles: centro, 4 bordas e 4 cantos.
 * Dado quais vizinhos cardinais são do mesmo terreno, escolhe a célula
 * (col,row) do atlas 3x3 que emenda direito com o que está ao redor
 * (outro terreno, horizonte, vazio).
 *
 * Máscara de vizinhos do mesmo terreno: N=1, E=2, S=4, W=8.
 * Convenção de atlas: linha 0 = borda norte, linha 2 = borda sul,
 * coluna 0 = borda oeste, coluna 2 = borda leste, (1,1) = centro.
 */

export const AUTOTILE_N = 1;
export const AUTOTILE_E = 2;
export const AUTOTILE_S = 4;
export const AUTOTILE_W = 8;

export interface AutotileCell {
  col: 0 | 1 | 2;
  row: 0 | 1 | 2;
  kind: 'center' | 'edge' | 'corner';
}

export function autotileCell(neighborMask: number): AutotileCell {
  const hasN = (neighborMask & AUTOTILE_N) !== 0;
  const hasE = (neighborMask & AUTOTILE_E) !== 0;
  const hasS = (neighborMask & AUTOTILE_S) !== 0;
  const hasW = (neighborMask & AUTOTILE_W) !== 0;
  const col = (!hasW ? 0 : !hasE ? 2 : 1) as 0 | 1 | 2;
  const row = (!hasN ? 0 : !hasS ? 2 : 1) as 0 | 1 | 2;
  const kind =
    col === 1 && row === 1 ? 'center' : col !== 1 && row !== 1 ? 'corner' : 'edge';
  return { col, row, kind };
}

/** Máscara a partir de uma função "vizinho é do mesmo terreno?". */
export function autotileMask(
  isSame: (dx: number, dz: number) => boolean,
): number {
  let mask = 0;
  if (isSame(0, -1)) mask |= AUTOTILE_N;
  if (isSame(1, 0)) mask |= AUTOTILE_E;
  if (isSame(0, 1)) mask |= AUTOTILE_S;
  if (isSame(-1, 0)) mask |= AUTOTILE_W;
  return mask;
}
