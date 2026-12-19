/**
 * Suavização pura (sem THREE/DOM): câmera, animação e movimento usam as
 * mesmas curvas, independentes da taxa de quadros — 30, 60 ou 144 fps
 * produzem a mesma trajetória, sem tremida nem salto.
 */

/** Fator de interpolação exponencial independente de fps. */
export function dampFactor(rate: number, dt: number): number {
  if (dt <= 0) return 0;
  return 1 - Math.exp(-Math.max(0, rate) * dt);
}

/** Aproxima `current` de `target` com amortecimento exponencial. */
export function damp(current: number, target: number, rate: number, dt: number): number {
  const next = current + (target - current) * dampFactor(rate, dt);
  // Snap final: sem deriva infinita de sub-pixel (jitter parado).
  return Math.abs(target - next) < 0.0005 ? target : next;
}

/** Curva 0->1 com entrada e saída suaves (crossfade, arranque, parada). */
export function smoothstep01(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/**
 * Mola criticamente amortecida (sem overshoot): segue o alvo rápido no
 * começo e assenta sem balançar. Usada na câmera de horizonte.
 * Retorna [posição, velocidade].
 */
export function criticallyDamped(
  current: number,
  velocity: number,
  target: number,
  smoothTime: number,
  dt: number,
): [number, number] {
  if (dt <= 0) return [current, velocity];
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  const nextVelocity = (velocity - omega * temp) * exp;
  let next = target + (change + temp) * exp;
  if (Math.abs(target - next) < 0.0005 && Math.abs(nextVelocity) < 0.001) {
    next = target;
    return [next, 0];
  }
  return [next, nextVelocity];
}

/**
 * Peso do crossfade entre dois frames de animação: sobe suave nos
 * primeiros `fadeSeconds` após a troca e fica em 1 (frame novo puro,
 * sem borrão permanente).
 */
export function crossfadeWeight(elapsedSinceChange: number, fadeSeconds = 0.07): number {
  if (fadeSeconds <= 0) return 1;
  return smoothstep01(elapsedSinceChange / fadeSeconds);
}

/**
 * Histerese de estado andando/parado: entra em "walk" acima de
 * `enterSpeed`, só volta a "idle" abaixo de `exitSpeed` — sem piscar
 * entre os dois quando a velocidade oscila no limiar.
 */
export function movingWithHysteresis(
  wasMoving: boolean,
  speed: number,
  enterSpeed = 0.55,
  exitSpeed = 0.32,
): boolean {
  return wasMoving ? speed > exitSpeed : speed > enterSpeed;
}
