import { GROUP_LABELS, type GroupId } from './catalog/assets';
import type { LocationId, NpcRole, RegionId } from './types';

/**
 * Grupos/facções e hostilidade por testemunha (correção do Otávio):
 * "Todas as partes tem grupo, a um personagem ou criatura ver que
 * destruiu algum objeto do seu grupo, vai virar seu inimigo."
 *
 * Regra: quando o player DESTRÓI uma decoração do grupo X ou MATA um
 * vivo do grupo X, todo personagem/criatura vivo do grupo X que
 * TESTEMUNHAR o ato vira inimigo do player (hostilidade persistente na
 * sessão — quem guarda a relação é o Engine/sistemas, que reaplicam
 * após respawn).
 *
 * Testemunha = mesmo location e (dentro do raio de visão no mundo
 * aberto OU no mesmo interior — interior é pequeno, todo mundo vê).
 * Grupo 'neutro' nunca gera hostilidade (pedra solta, cristal): não há
 * ninguém para se vingar. Grupo 'natureza' gera: derrubar uma árvore
 * enfurece as criaturas da natureza próximas (lobo, vaca, coelho...).
 */

export type { GroupId };
export { GROUP_LABELS };

/** Raio de visão da testemunha no mundo aberto, em tiles (unidades). */
export const WITNESS_RADIUS_TILES = 14;

/** Um vivo que pode testemunhar (snapshot puro vindo dos sistemas). */
export interface WitnessEntity {
  id: string;
  group: GroupId;
  x: number;
  z: number;
  location: LocationId;
  alive: boolean;
  /** Já era inimigo do player antes do ato. */
  hostile: boolean;
}

/** Ato do player contra um grupo: destruiu decoração ou matou um vivo. */
export interface DestructionEvent {
  group: GroupId;
  x: number;
  z: number;
  location: LocationId;
  kind: 'decoration' | 'living';
  /** Id da vítima/objeto destruído (nunca vira testemunha de si mesmo). */
  victimId?: string;
}

export interface WitnessResult {
  /** Ids que viraram inimigos agora (não inclui quem já era hostil). */
  newlyHostileIds: string[];
  /** Grupos que se voltaram contra o player neste ato (p/ toast). */
  groupsTurned: GroupId[];
}

export function isWitness(event: DestructionEvent, w: WitnessEntity): boolean {
  if (!w.alive) return false;
  if (event.victimId !== undefined && w.id === event.victimId) return false;
  if (event.group === 'neutro') return false;
  if (w.group !== event.group) return false;
  if (w.location !== event.location) return false;
  // Mesmo interior: todo mundo do grupo vê (sala pequena).
  if (event.location !== 'overworld') return true;
  return Math.hypot(w.x - event.x, w.z - event.z) <= WITNESS_RADIUS_TILES;
}

/**
 * Aplica a regra da testemunha sobre snapshots: devolve quem vira
 * inimigo. Puro — os sistemas de render marcam `living.hostile` nos ids
 * retornados e o Engine guarda os grupos hostis da sessão.
 */
export function applyWitnessHostility(
  event: DestructionEvent,
  witnesses: readonly WitnessEntity[],
): WitnessResult {
  const newlyHostileIds: string[] = [];
  for (const w of witnesses) {
    if (!w.hostile && isWitness(event, w)) newlyHostileIds.push(w.id);
  }
  return {
    newlyHostileIds,
    groupsTurned: newlyHostileIds.length > 0 ? [event.group] : [],
  };
}

/** "A taverna se voltou contra você!" */
export function groupTurnedMessage(group: GroupId): string {
  return `${GROUP_LABELS[group]} se voltou contra você!`;
}

// ------------------------------------------------- atribuição por entidade --

/** Grupo de um NPC pelo id/papel/location (todas as partes têm grupo). */
export function npcGroupFor(
  npcId: string,
  role: NpcRole,
  location: LocationId,
): GroupId {
  if (location === 'tavern' || role === 'barkeep') return 'taverna';
  if (location === 'blacksmith' || role === 'blacksmith') return 'ferraria';
  if (location === 'alchemist' || role === 'alchemist') return 'alquimista';
  void npcId; // Vargas (condutor) e os da praça: vila da pradaria
  return 'vila-pradaria';
}

/** Grupo dos slimes por região: magma é facção própria, resto é 'slimes'. */
export function slimeGroupFor(region: RegionId): GroupId {
  return region === 'magma' ? 'magma' : 'slimes';
}

/** Grupo das criaturas alpha do mundo aberto. */
export function alphaCreatureGroupFor(key: string): GroupId {
  if (key === 'dragon') return 'magma';
  if (key === 'horse') return 'vila-pradaria';
  return 'natureza'; // lobo, galinha, vaca, coelho
}

/** Grupo dono de um interior (decoração de dentro pertence a ele). */
export function interiorGroupFor(location: LocationId): GroupId {
  switch (location) {
    case 'tavern':
      return 'taverna';
    case 'blacksmith':
      return 'ferraria';
    case 'alchemist':
      return 'alquimista';
    case 'house':
      return 'vila-pradaria';
    case 'train_meadow':
    case 'zeppelin_mountains':
    case 'ship_beach':
      return 'vila-pradaria';
    case 'train_magma':
      return 'magma';
    default:
      return 'neutro';
  }
}
