import { BEACON_PALETTE } from './WorldRegions';
import type { BeaconColorId } from './types';

/**
 * Farol Silícico da praça — lógica pura (sem DOM/THREE), testável.
 *
 * A mecânica continua a mesma: estado global sincronizado
 * `beaconColor` (cyan/crimson/amber/emerald) via /api/db; ativar
 * avança para a próxima cor do ciclo. O que muda é a apresentação:
 * a cor exibida INTERPOLA suavemente até o alvo (local ou remoto),
 * em vez de trocar de textura chapada de um frame para o outro.
 */

export const BEACON_ORDER: BeaconColorId[] = ['cyan', 'crimson', 'amber', 'emerald'];

/** Duração da transição de cor do farol, em segundos. */
export const BEACON_TRANSITION_SEC = 1.6;

export function nextBeaconColor(current: BeaconColorId): BeaconColorId {
  const idx = BEACON_ORDER.indexOf(current);
  return BEACON_ORDER[(idx + 1) % BEACON_ORDER.length];
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/** '#22d3ee' | '22d3ee' | 0x22d3ee -> { r, g, b } em 0..255. */
export function hexToRgb(hex: string | number): RgbColor {
  const num =
    typeof hex === 'number'
      ? hex
      : parseInt(hex.replace(/^#/, ''), 16);
  const safe = Number.isFinite(num) ? num : 0;
  return {
    r: (safe >> 16) & 0xff,
    g: (safe >> 8) & 0xff,
    b: safe & 0xff,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const part = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Suavização ease-in-out (smoothstep) p/ a cor não "pular" no início/fim. */
export function smoothstep(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

/** Mistura duas cores hex com easing; t fora de 0..1 é preso nas pontas. */
export function mixHexColors(fromHex: string, toHex: string, t: number): string {
  const a = hexToRgb(fromHex);
  const b = hexToRgb(toHex);
  const u = smoothstep(t);
  return rgbToHex({
    r: a.r + (b.r - a.r) * u,
    g: a.g + (b.g - a.g) * u,
    b: a.b + (b.b - a.b) * u,
  });
}

/**
 * Transição de cor do farol: guarda a cor exibida agora e interpola
 * até o alvo. Se outro jogador sintonizar no meio da transição, o
 * novo alvo parte da cor atual exibida — nunca há salto.
 */
export class BeaconColorTransition {
  private fromHex: string;
  private toHex: string;
  private t = 1;
  readonly durationSec: number;
  targetId: BeaconColorId;

  constructor(initial: BeaconColorId = 'cyan', durationSec = BEACON_TRANSITION_SEC) {
    this.targetId = initial;
    this.fromHex = BEACON_PALETTE[initial].hex;
    this.toHex = this.fromHex;
    this.durationSec = Math.max(0.01, durationSec);
  }

  /** Cor exibida neste instante (hex). */
  get currentHex(): string {
    return mixHexColors(this.fromHex, this.toHex, this.t);
  }

  get settled(): boolean {
    return this.t >= 1;
  }

  /** Novo alvo (ativação local ou cor remota sincronizada). */
  setTarget(next: BeaconColorId): void {
    if (next === this.targetId && this.settled) return;
    this.fromHex = this.currentHex;
    this.toHex = BEACON_PALETTE[next].hex;
    this.targetId = next;
    this.t = 0;
  }

  /** Avança a transição; devolve a cor exibida. */
  advance(dt: number): string {
    if (this.t < 1) {
      this.t = clamp01(this.t + Math.max(0, dt) / this.durationSec);
    }
    return this.currentHex;
  }
}

export interface BeaconPulse {
  /** Flutuação vertical do cristal (unidades de mundo). */
  floatY: number;
  /** Escala do cristal (respiração suave). */
  crystalScale: number;
  /** Opacidade do halo de brilho atrás do cristal. */
  glowOpacity: number;
  /** Escala do halo. */
  glowScale: number;
  /** Escala do anel de runas no chão. */
  ringScale: number;
  /** Rotação do anel de runas (radianos). */
  ringRotation: number;
  /** Opacidade do feixe de luz. */
  beamOpacity: number;
  /** Intensidade da luz pontual do cristal. */
  lightIntensity: number;
}

/** Animação contínua do farol a partir do tempo decorrido (determinística). */
export function beaconPulse(elapsed: number): BeaconPulse {
  const breathe = Math.sin(elapsed * 2.1);
  const shimmer = Math.sin(elapsed * 3.7 + 1.3);
  return {
    floatY: Math.sin(elapsed * 1.6) * 0.14,
    crystalScale: 1 + breathe * 0.045,
    glowOpacity: 0.5 + breathe * 0.16,
    glowScale: 1 + breathe * 0.1,
    ringScale: 1 + Math.sin(elapsed * 2.6) * 0.05,
    ringRotation: elapsed * 0.28,
    beamOpacity: 0.16 + shimmer * 0.05,
    lightIntensity: 26 + breathe * 7,
  };
}

export interface BeaconSpark {
  /** Ângulo ao redor do cristal (radianos). */
  angle: number;
  /** Distância horizontal do eixo do farol. */
  radius: number;
  /** Altura acima da base do farol. */
  height: number;
  /** 0..1 — some no nascimento e no topo do ciclo. */
  alpha: number;
  /** Escala da faísca. */
  scale: number;
}

/**
 * Faíscas que sobem em espiral ao redor do cristal. Cada índice tem
 * fase/velocidade próprias derivadas deterministicamente — sem estado
 * por partícula e sem alocação por frame além do objeto devolvido.
 */
export function beaconSpark(index: number, elapsed: number): BeaconSpark {
  const seed = (index * 0.6180339887) % 1; // razão áurea: fases bem espalhadas
  const period = 2.6 + (index % 5) * 0.45;
  const cycle = ((elapsed / period + seed) % 1 + 1) % 1;
  const angle = seed * Math.PI * 2 + elapsed * (0.55 + (index % 3) * 0.14);
  return {
    angle,
    radius: 0.55 + cycle * 0.85,
    height: 2.1 + cycle * 2.9,
    alpha: Math.sin(cycle * Math.PI),
    scale: 0.1 + Math.sin(cycle * Math.PI) * 0.14,
  };
}

/** Rótulo do prompt [E] do farol: nome, cor atual e próxima do ciclo. */
export function beaconPrompt(current: BeaconColorId): { label: string; sublabel: string } {
  const pal = BEACON_PALETTE[current];
  const next = BEACON_PALETTE[nextBeaconColor(current)];
  return {
    label: `Sintonizar Farol Silícico — cor atual: ${pal.shortLabel}`,
    sublabel: `Próxima: ${next.shortLabel} · muda para todos os jogadores online`,
  };
}
