import type { Point } from '@ultrasim/core';
import { mul, turn, type Complex } from '../complex.ts';
import { arrivalsAt, fanOf, type Arrival, type Fan, type Scene, type Strip } from './fan.ts';
import type { Wave } from '../waves.ts';

/** Loss in the part: dB per metre = a1 f + a4 f^4, f in MHz (PHYSICS.md 11, Ono 2020). */
export interface Loss {
  L: readonly [a1: number, a4: number];
  T: readonly [a1: number, a4: number];
}
export const lossAt = ([a1, a4]: Loss['L'], f: number) => a1 * (f / 1e6) + a4 * (f / 1e6) ** 4;

/** A probe on the part, cut into strips. One for sending and one for receiving, or the same for both. */
export interface Emitter {
  scene: Scene;
  strips: Strip[];
  /** Round elements: the strips have different lengths, so each spreads in its own way across the drawing. */
  round: boolean;
  /** Middle of the element across the drawing, and the slant of the dual wedge as sin / speed. */
  side: number;
  slant: number;
  loss: Loss | null;
}

/** Fresnel integrals C + i S (Abramowitz and Stegun 7.3): series up to 2.5, then the rational form 7.3.32. */
export function fresnel(x: number): Complex {
  const a = Math.abs(x);
  let c = 0;
  let s = 0;
  if (a < 2.5) {
    const t = (Math.PI / 2) * a * a;
    let term = a;
    for (let n = 0; n < 60 && Math.abs(term) > 1e-12; n++) {
      const v = term / (2 * n + 1);
      if (n % 2 === 0) c += n % 4 === 0 ? v : -v;
      else s += n % 4 === 1 ? v : -v;
      term *= t / (n + 1);
    }
  } else {
    const f = (1 + 0.926 * a) / (2 + 1.792 * a + 3.104 * a * a);
    const g = 1 / (2 + 4.142 * a + 3.492 * a * a + 6.67 * a ** 3);
    const t = (Math.PI / 2) * a * a;
    c = 0.5 + f * Math.sin(t) - g * Math.cos(t);
    s = 0.5 - f * Math.cos(t) - g * Math.sin(t);
  }
  return x < 0 ? [-c, -s] : [c, s];
}

/** Fresnel integrals at steps of 1 / 512 up to 6. Straight lines between the steps are right within 1e-5. */
const STEPS = 512;
const TOP = 6;
let sheet: Float64Array | null = null;
const tabled = () => {
  if (sheet) return sheet;
  sheet = new Float64Array(2 * (TOP * STEPS + 2));
  for (let i = 0; i < sheet.length / 2; i++) sheet.set(fresnel(i / STEPS), 2 * i);
  return sheet;
};

/**
 * Spread across the drawing, for a strip from -half to +half and a point at y (PHYSICS.md 5.2). Near the middle plane
 * the time grows with the square of the distance: (y - y')^2 / 2 Q, with Q the sum of speed x length along the way. The
 * strip sum over y' is then a Fresnel integral. c1: speed at the strip.
 */
export function spreadAcross(Q: number, f: number, half: number, y: number, c1: number): Complex {
  const k = Math.sqrt((2 * f) / Q);
  const size = Math.sqrt(c1 / Q) / k;
  const t = tabled();
  let [c, s] = [0, 0];
  for (const x of [(half - y) * k, (half + y) * k]) {
    const a = Math.abs(x);
    const way = x < 0 ? -1 : 1;
    if (a >= TOP) {
      const v = fresnel(a);
      c += way * v[0];
      s += way * v[1];
      continue;
    }
    const i = Math.floor(a * STEPS);
    const u = a * STEPS - i;
    c += way * ((t[2 * i] as number) * (1 - u) + (t[2 * i + 2] as number) * u);
    s += way * ((t[2 * i + 1] as number) * (1 - u) + (t[2 * i + 3] as number) * u);
  }
  return [c * size, s * size];
}

/** The same for an emitter that stands beside the middle plane and may lean towards it (dual probes). */
export function acrossAt(e: Emitter, half: number, Q: number, f: number, y: number): Complex {
  const c1 = speedAt(e);
  const v = spreadAcross(Q, f, half, y - e.side - e.slant * Q, c1);
  if (e.slant === 0) return v;
  return mul(v, turn(2 * Math.PI * f * (e.slant * (y - e.side) - (e.slant * e.slant * Q) / 2)));
}

/** Speed right under the element. Without a wedge the wave of the first leg does not matter: both use the same. */
export const speedAt = ({ scene }: Emitter) => scene.wedge?.cL ?? scene.part.cL;

export const fansOf = (e: Emitter, waves: readonly Wave[]): Fan[] =>
  e.strips.map((s) => fanOf(e.scene, s, waves));

/** Every arrival at a point on one leg. */
export function arriving(e: Emitter, fans: readonly Fan[], leg: number, [x, z]: Point): Arrival[] {
  const out: Arrival[] = [];
  const wave = fans[0]?.sheets[leg]?.wave ?? 'L';
  const c = wave === 'L' ? e.scene.part.cL : e.scene.part.cT;
  for (const fan of fans) arrivalsAt(fan, leg, x, z, c, out);
  return out;
}

/** Firing delay and weight of each element, counted from 0. Elements that do not fire have weight 0. */
export interface Firing {
  delays: ArrayLike<number>;
  weights: ArrayLike<number>;
}

/** The field of a beam at one point: one complex value for each frequency, turned back by the mean arrival time. */
export interface At {
  re: Float64Array;
  im: Float64Array;
  /** Mean arrival time, seconds. The values above are relative to it. */
  time: number;
  /** Mean direction, and mean speed x length for the spread across the drawing. */
  dx: number;
  dz: number;
  across: number;
  /**
   * Round elements: the same before the spread across the drawing, for each length of strip by itself, one row of
   * frequencies after the other.
   */
  parts: { re: Float64Array; im: Float64Array } | null;
}

/** The different lengths of the strips of a round element, and which one each strip has. */
const lengths = new WeakMap<Strip[], { halves: number[]; of: Map<Strip, number> }>();
export function lengthsOf(strips: Strip[]) {
  let found = lengths.get(strips);
  if (!found) {
    const halves: number[] = [];
    const of = new Map<Strip, number>();
    for (const s of strips) {
      let i = halves.findIndex((h) => Math.abs(h - s.half) < 1e-9);
      if (i < 0) i = halves.push(s.half) - 1;
      of.set(s, i);
    }
    lengths.set(strips, (found = { halves, of }));
  }
  return found;
}

/**
 * Adds the strips of a beam at one point (PHYSICS.md 5.2). One frequency after the other is one turn further, so each
 * strip needs one sine and one cosine for all of them. null: the beam does not come here.
 */
export function fieldAt(
  e: Emitter,
  arrivals: readonly Arrival[],
  firing: Firing,
  frequencies: Float64Array,
): At | null {
  let [weight, time, dx, dz, across, farL, farT] = [0, 0, 0, 0, 0, 0, 0];
  for (const a of arrivals) {
    const w = firing.weights[a.strip.element] as number;
    if (!w) continue;
    const size = w * Math.sqrt(a.re * a.re + a.im * a.im);
    weight += size;
    time += size * (a.time + (firing.delays[a.strip.element] as number));
    dx += size * a.dx;
    dz += size * a.dz;
    across += size * a.across;
    farL += size * a.farL;
    farT += size * a.farT;
  }
  if (weight === 0) return null;
  time /= weight;
  across /= weight;
  const n = frequencies.length;
  const round = e.round ? lengthsOf(e.strips) : null;
  const rows = round ? round.halves.length : 1;
  const re = new Float64Array(n * rows);
  const im = new Float64Array(n * rows);
  const f0 = frequencies[0] as number;
  const df = n > 1 ? (frequencies[1] as number) - f0 : 0;
  for (const a of arrivals) {
    const w = firing.weights[a.strip.element] as number;
    if (!w) continue;
    const row = round ? n * (round.of.get(a.strip) as number) : 0;
    const late = 2 * Math.PI * (a.time + (firing.delays[a.strip.element] as number) - time);
    let [c, s] = [Math.cos(late * f0), Math.sin(late * f0)];
    const [cd, sd] = [Math.cos(late * df), Math.sin(late * df)];
    for (let i = 0; i < n; i++) {
      const x = Math.PI * a.wide * (frequencies[i] as number);
      const q = x * x;
      // sin(x) / x, as a series while it is short: right within 1e-7.
      const face =
        w * (x < 1 ? 1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - q / 72))) : Math.sin(x) / x);
      const [ar, ai] = [a.re * face, a.im * face];
      re[row + i] = (re[row + i] as number) + ar * c - ai * s;
      im[row + i] = (im[row + i] as number) + ar * s + ai * c;
      const turned = c * cd - s * sd;
      s = s * cd + c * sd;
      c = turned;
    }
  }
  if (e.loss) {
    const { L, T } = e.loss;
    for (let i = 0; i < n; i++) {
      const f = frequencies[i] as number;
      const left = 10 ** (-((farL / weight) * lossAt(L, f) + (farT / weight) * lossAt(T, f)) / 20);
      for (let r = 0; r < rows; r++) {
        re[r * n + i] = (re[r * n + i] as number) * left;
        im[r * n + i] = (im[r * n + i] as number) * left;
      }
    }
  }
  const l = Math.sqrt(dx * dx + dz * dz) || 1;
  const at = { time, dx: dx / l, dz: dz / l, across };
  if (!round) return { ...at, re, im, parts: null };
  const [sumRe, sumIm] = [new Float64Array(n), new Float64Array(n)];
  const c1 = speedAt(e);
  round.halves.forEach((half, r) => {
    for (let i = 0; i < n; i++) {
      const v = spreadAcross(across, frequencies[i] as number, half, 0, c1);
      const [x, y] = [re[r * n + i] as number, im[r * n + i] as number];
      sumRe[i] = (sumRe[i] as number) + x * v[0] - y * v[1];
      sumIm[i] = (sumIm[i] as number) + x * v[1] + y * v[0];
    }
  });
  return { ...at, re: sumRe, im: sumIm, parts: { re, im } };
}

/**
 * Cuts a straight element into strips. A strip must be narrow enough to look like a line from the first place the sound
 * reaches: half a wavelength when the element lies on the part, wider with a wedge between (case B06).
 */
export function cut(
  width: number,
  half: number,
  middle: Point,
  along: Point,
  out: Point,
  element: number,
  round: boolean,
  wavelength: number,
  distance: number,
): Strip[] {
  const most = Math.max(wavelength / 2, Math.min(width, Math.sqrt((distance * wavelength) / 6)));
  const n = Math.max(1, Math.ceil(width / (round ? Math.min(most, width / 12) : most)));
  return Array.from({ length: n }, (_, i) => {
    const at = ((i + 0.5) / n - 0.5) * width;
    return {
      p: [middle[0] + at * along[0], middle[1] + at * along[1]] as const,
      out,
      width: width / n,
      half: round ? Math.sqrt(Math.max(0, (width / 2) ** 2 - at * at)) : half,
      element,
    };
  });
}
