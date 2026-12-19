/**
 * Estágio atual do mundo — decisão do Otávio (2026-12-19): ir aos poucos.
 *
 * Jogar coloca o player num mundo PLANO de natureza, sem nada: só o chão
 * e o player. Casas, NPCs, criaturas, decoração, cristal e zonas continuam
 * existindo no código (sistemas intactos), mas NÃO são colocados no mundo
 * neste estágio. O Otávio vai pedir para adicionar um por um; cada adição
 * futura liga a sua flag aqui (ou troca o estágio) em vez de espalhar
 * condicionais pelo Engine.
 */
export const WORLD_STAGE = {
  /** Mundo plano de natureza vazio (só chão + player + outros players). */
  emptyNature: true,
  /** Raio jogável do campo (m); a borda é suave, sem parede visível. */
  fieldRadius: 90,
} as const;

let stageOverride: boolean | null = null;

export function isEmptyNatureStage(): boolean {
  return stageOverride ?? WORLD_STAGE.emptyNature;
}

/** Só p/ testes dos sistemas antigos (oceano, regiões) fora do estágio. */
export function setEmptyNatureStageForTest(value: boolean | null): void {
  stageOverride = value;
}

/** Mantém (x,z) dentro do campo circular, deslizando pela borda. */
export function clampToField(
  x: number,
  z: number,
  radius: number = WORLD_STAGE.fieldRadius,
): { x: number; z: number } {
  const d = Math.hypot(x, z);
  if (d <= radius || d === 0) return { x, z };
  const s = radius / d;
  return { x: x * s, z: z * s };
}
