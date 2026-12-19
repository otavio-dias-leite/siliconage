/**
 * Vida/combate de seres vivos (módulo puro, sem THREE/DOM).
 *
 * Todo ser vivo do Silicon Age — player, NPC/personagem e criatura
 * (slimes, criaturas alpha) — tem HP, recebe dano, morre e respawna
 * depois de um tempo. Árvore NÃO é criatura nem ser vivo: é decoração
 * com duração (src/game/Decoration.ts), fora deste sistema. O estado é mutável de propósito: cada
 * sistema de render guarda um `LivingState` por entidade e chama estas
 * funções; HP não é persistido (save/presença/chat não mudam).
 */

export type LivingKind = 'player' | 'npc' | 'creature';

export interface LivingState {
  kind: LivingKind;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** Instante (ms, relógio do chamador) em que respawna; 0 = não está morto. */
  respawnAtMs: number;
  /** Último dano recebido (ms), p/ flash/hostilidade. */
  lastHitAtMs: number;
  /** Provocado: passa a causar dano de contato ao player. */
  hostile: boolean;
}

export interface DamageResult {
  /** Dano efetivamente aplicado (0 se já estava morto). */
  damageDealt: number;
  /** True só no golpe que mata. */
  died: boolean;
  hpLeft: number;
}

export interface LivingDrop {
  meat: number;
  gold: number;
  xp: number;
}

/** Tempos de respawn padrão por tipo de ser vivo. */
export const RESPAWN_DELAY_MS: Record<LivingKind, number> = {
  player: 4_000,
  npc: 20_000,
  creature: 14_000,
};

export function createLiving(
  kind: LivingKind,
  maxHp: number,
  hostile = false,
): LivingState {
  const hp = Math.max(1, Math.round(maxHp));
  return {
    kind,
    hp,
    maxHp: hp,
    alive: true,
    respawnAtMs: 0,
    lastHitAtMs: 0,
    hostile,
  };
}

/**
 * Aplica dano. Quem apanha de um player fica hostil (NPC guerreiro
 * provocado revida; lojista provocado também morde de perto).
 * Morto não recebe mais dano e não morre duas vezes.
 */
export function applyDamage(
  state: LivingState,
  amount: number,
  nowMs: number,
  options?: { respawnDelayMs?: number; provoke?: boolean },
): DamageResult {
  if (!state.alive || amount <= 0) {
    return { damageDealt: 0, died: false, hpLeft: state.hp };
  }
  const dealt = Math.min(state.hp, amount);
  state.hp -= dealt;
  state.lastHitAtMs = nowMs;
  if (options?.provoke) state.hostile = true;
  let died = false;
  if (state.hp <= 0) {
    state.hp = 0;
    state.alive = false;
    died = true;
    const delay = options?.respawnDelayMs ?? RESPAWN_DELAY_MS[state.kind];
    state.respawnAtMs = nowMs + Math.max(0, delay);
  }
  return { damageDealt: dealt, died, hpLeft: state.hp };
}

export function healLiving(state: LivingState, amount: number): number {
  if (!state.alive || amount <= 0) return 0;
  const healed = Math.min(state.maxHp - state.hp, amount);
  state.hp += healed;
  return healed;
}

/**
 * Avança o relógio do ser: se estava morto e o tempo de respawn chegou,
 * revive com HP cheio (e sem hostilidade, salvo criatura naturalmente
 * hostil — quem chama pode re-marcar). Retorna true no frame do respawn.
 */
export function tickLiving(state: LivingState, nowMs: number): boolean {
  if (state.alive) return false;
  if (state.respawnAtMs > 0 && nowMs >= state.respawnAtMs) {
    state.alive = true;
    state.hp = state.maxHp;
    state.respawnAtMs = 0;
    state.hostile = false;
    return true;
  }
  return false;
}

/** Segundos restantes p/ respawn (0 se vivo ou já pode reviver). */
export function respawnInSec(state: LivingState, nowMs: number): number {
  if (state.alive || state.respawnAtMs <= 0) return 0;
  return Math.max(0, (state.respawnAtMs - nowMs) / 1000);
}

/**
 * Dano de contato (slime encostando, NPC provocado, lobo) tem cooldown
 * para não derreter o player em um frame.
 */
export function canDealContactDamage(
  lastContactAtMs: number,
  nowMs: number,
  cooldownMs = 900,
): boolean {
  return nowMs - lastContactAtMs >= cooldownMs;
}

/** Drops ao morrer, por tipo de ser (carne/ouro/XP quando aplicável). */
export function dropsForLiving(kind: LivingKind, power = 1): LivingDrop {
  const p = Math.max(1, Math.round(power));
  switch (kind) {
    case 'creature':
      return { meat: 1, gold: 10 + p * 5, xp: 25 + p * 10 };
    case 'npc':
      return { meat: 0, gold: 20 + p * 10, xp: 40 + p * 15 };
    case 'player':
      return { meat: 0, gold: 0, xp: 0 };
  }
}

/**
 * O alvo está no arco do ataque? Mesma regra dos slimes: dentro do
 * alcance e não atrás do atacante (salvo colado).
 */
export function isInAttackArc(
  attackerX: number,
  attackerZ: number,
  facingAngle: number,
  targetX: number,
  targetZ: number,
  reach: number,
): boolean {
  const dx = targetX - attackerX;
  const dz = targetZ - attackerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > reach) return false;
  if (dist <= 1.3) return true;
  const dot = (dx * Math.sin(facingAngle) + dz * Math.cos(facingAngle)) / dist;
  return dot >= -0.15;
}
