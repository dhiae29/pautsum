import { DEG } from '../waves.ts';

/**
 * Type 308 weld steel: elastic constants along the cube axes, Pa, and density. Connolly, thesis, Imperial College
 * London, table 2.3.
 */
const GRAIN = { c11: 216e9, c13: 145e9, c44: 129e9, rho: 7900 };

/**
 * Speed in one even grain direction, m/s. angle: from the grain to the way the wave front moves, degrees. Christoffel's
 * equation in the plane of two cube axes; the larger root is the longitudinal wave.
 */
export function grainSpeed(angle: number, wave: 'L' | 'T'): number {
  const { c11, c13, c44, rho } = GRAIN;
  const [s, n] = [Math.sin(angle * DEG), Math.cos(angle * DEG)];
  const a = c11 * s * s + c44 * n * n;
  const b = c44 * s * s + c11 * n * n;
  const d = (c13 + c44) * s * n;
  const root = Math.hypot((a - b) / 2, d);
  return Math.sqrt(((a + b) / 2 + (wave === 'L' ? root : -root)) / rho);
}

/** How far the beam goes to the side of the way its wave front moves, degrees: tan = v'(angle) / v(angle). */
export function grainBend(angle: number, wave: 'L' | 'T'): number {
  const h = 1e-3;
  const slope = (grainSpeed(angle + h, wave) - grainSpeed(angle - h, wave)) / (2 * h * DEG);
  return Math.atan(slope / grainSpeed(angle, wave)) / DEG;
}

/**
 * Speed of the first wave in a plate, m/s: S0 moves both faces against each other, A0 bends the plate. fd: frequency
 * times thickness, Hz m. Rayleigh-Lamb equations (Rayleigh 1888, Lamb 1917). null: none found.
 */
export function plateSpeed(family: 'S' | 'A', fd: number, cL: number, cT: number): number | null {
  if (!(fd > 0 && cT > 0 && cL > cT * Math.SQRT2)) return null;
  const w = 2 * Math.PI * fd;
  const value = (c: number) => {
    const k = w / c;
    const p2 = (w / cL) ** 2 - k * k;
    const q2 = (w / cT) ** 2 - k * k;
    const [p, q] = [Math.sqrt(Math.abs(p2)), Math.sqrt(Math.abs(q2))];
    // Without the factor e^(v / 2), which both terms share: thick plates would leave the range of numbers.
    const cos = (v2: number, v: number) => (v2 < 0 ? (1 + Math.exp(-v)) / 2 : Math.cos(v / 2));
    const sinc = (v2: number, v: number) =>
      v < 1e-9 ? 0.5 : (v2 < 0 ? (1 - Math.exp(-v)) / 2 : Math.sin(v / 2)) / v;
    return family === 'S'
      ? (q2 - k * k) ** 2 * cos(p2, p) * sinc(q2, q) + 4 * k * k * p2 * sinc(p2, p) * cos(q2, q)
      : (q2 - k * k) ** 2 * sinc(p2, p) * cos(q2, q) + 4 * k * k * q2 * sinc(q2, q) * cos(p2, p);
  };
  // The first wave of a family is the slowest one. Steps of 1 per 1000 are far finer than the way between two waves.
  const least = Math.min(0.5 * cT, 0.5 * Math.sqrt((w * cT) / 2));
  let before = value(least);
  for (let c = least; c < 2 * cL;) {
    const next = c * 1.001;
    const now = value(next);
    if (before > 0 !== now > 0) {
      let [lo, hi] = [c, next];
      for (let i = 0; i < 50; i++) {
        const m = (lo + hi) / 2;
        if (value(m) > 0 === before > 0) lo = m;
        else hi = m;
      }
      return lo;
    }
    [c, before] = [next, now];
  }
  return null;
}

/** Speed of a pulse of that wave: c / (1 - (fd / c) dc/dfd). */
export function platePulse(family: 'S' | 'A', fd: number, cL: number, cT: number): number | null {
  const [a, c, b] = [0.999, 1, 1.001].map((v) => plateSpeed(family, v * fd, cL, cT));
  return a && b && c ? c / (1 - (fd / c) * ((b - a) / (0.002 * fd))) : null;
}
