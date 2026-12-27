import type { Point } from '@ultrasim/core';
import { div, mul, plus, size, sub, times, turn, type Complex } from '../complex.ts';
import { bandOf, bandsFor, put, type Ears, type Shot, type Trace } from './echo.ts';
import { speedAt, type Emitter, type Firing } from '../beams/field.ts';
import { atInterface } from '../interface.ts';

/** Root with a positive real part. */
const rootC = ([x, y]: Complex): Complex => {
  const m = Math.hypot(x, y);
  const re = Math.sqrt(Math.max(0, (m + x) / 2));
  return re < 1e-300 ? [0, Math.sqrt(m)] : [re, y / (2 * re)];
};

/**
 * Lateral wave of a force on the free surface of a solid, heard at the same surface: as a share of the L wave that the
 * same force sends straight down to the same distance. kr: 2 pi distance / wavelength. K = cL / cT. The phase without
 * the travel time.
 *
 * Lamb's problem (Lamb 1904; Miller and Pursey 1954): the movement of the surface is the integral over p of
 * qL / ((K² - 2 p²)² + 4 p² qL qT) exp(i k r p). The part that travels with cL is the integral round its branch point
 * at p = 1. Far away it falls as 1 / (1 - 2 / K²)² / kr, but slowly, so the integral itself is used. Our full-wave
 * test solver confirms it (case W11).
 */
export function lateralShare(kr: number, K: number): Complex {
  const value = (p: Complex, sign: number): Complex => {
    const p2 = mul(p, p);
    const qL = times(rootC(sub([1, 0], p2)), sign);
    const qT = rootC(sub([K * K, 0], p2));
    const a = sub([K * K, 0], times(p2, 2));
    return div(qL, plus(mul(a, a), times(mul(p2, mul(qL, qT)), 4)));
  };
  // p = 1 + i s, s = v² / kr: the rest falls as exp(-v²).
  const n = 80;
  const top = 5;
  let sum: Complex = [0, 0];
  for (let i = 0; i < n; i++) {
    const v = ((i + 0.5) / n) * top;
    const p: Complex = [1, (v * v) / kr];
    const step = sub(value(p, 1), value(p, -1));
    sum = plus(sum, times(step, (Math.exp(-v * v) * 2 * v * top) / n / kr));
  }
  const bulk = times(turn(-Math.PI / 4), Math.sqrt((2 * Math.PI) / kr));
  const share = div(times(mul(sum, [0, 1]), K ** 4), bulk);
  // Which way round the branch point: the one whose far value is -i / (1 - 2 / K²)² / kr.
  return share[1] < 0 ? share : times(share, -1);
}

/** What remains of it far away. */
export const lateralFar = (kr: number, K: number) => 1 / (1 - 2 / (K * K)) ** 2 / kr;

interface Ray {
  /** From firing to the surface. */
  time: number;
  /** Place along the surface where it starts to run along it. */
  along: number;
  weight: number;
  /** Width x sin / speed of the strip. */
  wide: number;
}

/**
 * Rays that meet the surface at the critical angle, one for each strip. From there the wave has the height that Lamb's
 * problem gives for a force. The wedge is put in place of a force that sends the same close to the surface:
 * T cos2 / cos1 c1 / c2 against cos2 / (K² - 2), the limit of contactDirectivity.
 */
function raysAlong(e: Emitter, firing: Firing, towards: number): Ray[] {
  const { part, wedge, into, plain, foot } = e.scene;
  const K = part.cL / part.cT;
  const c1 = speedAt(e);
  const ahead: Point = [into[1], -into[0]];
  const sin1 = wedge ? c1 / part.cL : 1;
  const cos1 = Math.sqrt(1 - sin1 * sin1);
  const strength = wedge
    ? (size(atInterface(wedge, part, 'L', 0.9999 / part.cL).amplitude.TL) / cos1) * sin1 * (K * K - 2)
    : plain
      ? K * K
      : 1;
  return e.strips.flatMap((s) => {
    const weight = firing.weights[s.element] as number;
    if (!weight) return [];
    const gap = wedge && foot ? (foot.p[0] - s.p[0]) * into[0] + (foot.p[1] - s.p[1]) * into[1] : 0;
    const way = wedge ? gap / cos1 : 0;
    const dx = towards * sin1 * ahead[0] + cos1 * into[0];
    const dz = towards * sin1 * ahead[1] + cos1 * into[1];
    return {
      time: way / c1 + (firing.delays[s.element] as number),
      along: s.p[0] * ahead[0] + s.p[1] * ahead[1] + towards * way * sin1,
      weight: weight * strength * s.width * 2 * s.half,
      wide: plain ? 0 : (s.width * Math.abs(dx * s.out[1] - dz * s.out[0])) / c1,
    };
  });
}

/**
 * The lateral wave between two probes on a flat surface, in the units of the echo chain: with a force that sends D / r,
 * the chain gives cL² / (2 K^4) / r times the share above. Minus: the chain counts a free wall as -1.
 */
export function lateralEcho({ tx, rx, pulse }: Ears, shot: Shot, trace: Trace) {
  const { part, into } = tx.scene;
  const [a, b] = [tx.strips[0] as (typeof tx.strips)[number], rx.strips[0] as (typeof tx.strips)[number]];
  const way = Math.sign((b.p[0] - a.p[0]) * into[1] - (b.p[1] - a.p[1]) * into[0]);
  const sides = [
    { rays: raysAlong(tx, shot.tx, way), dir: way },
    { rays: raysAlong(rx, shot.rx, -way), dir: -way },
  ].map(({ rays, dir }) => {
    const mean = (of: (r: Ray) => number) => rays.reduce((sum, r) => sum + of(r), 0) / rays.length;
    const [middle, late] = [mean((r) => r.along), mean((r) => r.time)];
    const at = (f: number) =>
      rays.reduce<Complex>(
        (sum, r) => {
          const x = Math.PI * r.wide * f;
          const phase = 2 * Math.PI * f * (r.time - late - (dir * (r.along - middle)) / part.cL);
          return plus(sum, times(turn(phase), r.weight * (x < 1e-6 ? 1 : Math.sin(x) / x)));
        },
        [0, 0],
      );
    return { middle, late, at };
  });
  const [A, B] = sides as [(typeof sides)[number], (typeof sides)[number]];
  const r = Math.abs(B.middle - A.middle);
  const K = part.cL / part.cT;
  const half = (e: Emitter) => Math.max(...e.strips.map((s) => s.half));
  const [h1, h2] = [half(tx), half(rx)];
  const { f, share } = bandOf(pulse, pulse.tune ? bandsFor(pulse, 0, 28) : 28);
  const re = new Float64Array(f.length);
  const im = new Float64Array(f.length);
  f.forEach((hz, k) => {
    // Two faces with some width see each other a little less than two points do.
    let across: Complex = [0, 0];
    for (let i = 0; i < 64; i++) {
      const y = (((i % 8) + 0.5) / 4 - 1) * h1 - ((Math.floor(i / 8) + 0.5) / 4 - 1) * h2;
      across = plus(across, times(turn((Math.PI * hz * y * y) / (part.cL * r)), 1 / 64));
    }
    const g = (-(share[k] as number) * hz * part.cL ** 2) / (pulse.f0 * 2 * K ** 4 * r);
    const kr = (2 * Math.PI * hz * r) / part.cL;
    const v = mul(mul(times(lateralShare(kr, K), g), across), mul(A.at(hz), B.at(hz)));
    [re[k], im[k]] = v;
  });
  put(trace, pulse.f0, f, re, im, A.late + B.late + r / part.cL);
}
