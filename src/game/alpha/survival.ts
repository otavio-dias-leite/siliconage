/**
 * Alpha 1.0 — survival: fome drena com o tempo; zerada, drena a vida.
 * Comer carne (drop de criaturas) restaura a fome. Robóticos não sentem fome.
 */
export interface SurvivalState { hunger: number; hp: number; maxHp: number }

export function tickSurvival(state: SurvivalState, dtSec: number, element = 'terra'): SurvivalState {
  if (element === 'robotico') return state;
  const hunger = Math.max(0, Math.min(100, state.hunger - dtSec * 0.35));
  const hp = hunger <= 0 ? Math.max(1, state.hp - dtSec * 0.8) : state.hp;
  return { ...state, hunger, hp };
}

export function eatMeat(state: SurvivalState, meatCount: number): { state: SurvivalState; meatCount: number; ate: boolean } {
  if (meatCount <= 0) return { state, meatCount, ate: false };
  return {
    state: { ...state, hunger: Math.min(100, state.hunger + 55), hp: Math.min(state.maxHp, state.hp + 10) },
    meatCount: meatCount - 1,
    ate: true,
  };
}
