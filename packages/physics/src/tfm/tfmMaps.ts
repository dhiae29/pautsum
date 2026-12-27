import { metalAt, type Point, type Section } from '@ultrasim/core';
import type { Complex } from '../complex.ts';
import {
  alongPart,
  bandOf,
  bandsFor,
  faceSpot,
  holeSpot,
  type Ears,
  type Memo,
  type Pulse,
  type Spot,
} from '../signals/echo.ts';
import type { ElementRow, Path } from './elements.ts';
import type { Lattice } from '../beams/fan.ts';
import { fieldAt } from '../beams/field.ts';
import type { Solid } from '../scatter.ts';
import { DEG, type Wave } from '../waves.ts';

/**
 * The sound of every element at one place along one path, at the centre frequency (PHYSICS.md 9). Slowness: the way
 * of travel over the speed, so that a place moved by d is reached d . p later.
 */
export interface Ways {
  re: Float64Array;
  im: Float64Array;
  dx: Float64Array;
  dz: Float64Array;
  px: Float64Array;
  pz: Float64Array;
  /** Mean of speed x length over the elements that reach here, for the spread along the part. 0: none does. */
  across: number;
}

const ONE = { delays: new Float64Array(512), weights: new Float64Array(512).fill(1) };
/**
 * Per strip, the arrivals within `gap` of its first one. The TFM picture is focused on the first arrival only;
 * a later ray (another way off a wall, microseconds later) lands elsewhere in it, but at one frequency it would mix.
 */
function firstOnly<A extends { strip: unknown; time: number }>(all: readonly A[], gap: number): A[] {
  const first = new Map<unknown, number>();
  for (const a of all) first.set(a.strip, Math.min(first.get(a.strip) ?? Infinity, a.time));
  return all.filter((a) => a.time <= (first.get(a.strip) as number) + gap);
}

export function waysAt(row: ElementRow, path: Path, p: Point, f0: number): Ways {
  const n = row.count;
  const [re, im, dx, dz, px, pz] = Array.from({ length: 6 }, () => new Float64Array(n)) as [
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
  ];
  const part = row.e.scene.part;
  const c = path[path.length - 1] === 'L' ? part.cL : part.cT;
  const f = Float64Array.of(f0);
  let [sum, count] = [0, 0];
  for (let e = 0; e < n; e++) {
    const at = fieldAt(row.e, firstOnly(row.arrivals(e, path, p), 1 / f0), ONE, f);
    if (!at) continue;
    const l = Math.hypot(at.dx, at.dz);
    [re[e], im[e], dx[e], dz[e]] = [at.re[0] as number, at.im[0] as number, at.dx / l, at.dz / l];
    [px[e], pz[e]] = [at.dx / l / c, at.dz / l / c];
    sum += at.across;
    count++;
  }
  return { re, im, dx, dz, px, pz, across: count ? sum / count : 0 };
}

/** What the map looks for: the reference hole, or a flat flaw at an angle from the scan face, degrees (as flaws). */
export type Target = { kind: 'hole'; diameter: number } | { kind: 'flat'; angle: number; height: number };

/**
 * The echo of the target for two ways in, by whole degrees of each way (0: straight down, turning to +x). From the
 * same spots as the element data (echo.ts), at one frequency. A hole sees only the angle between both ways.
 */
function echoTable(solid: Solid, waves: readonly [Wave, Wave], target: Target, pulse: Pulse) {
  const { f0 } = pulse;
  const f = Float64Array.of(f0);
  const way = (deg: number) => ({ dx: Math.sin(deg * DEG), dz: Math.cos(deg * DEG) });
  if (target.kind === 'hole') {
    const r = target.diameter / 2;
    const spot = holeSpot(solid, waves, [0, 0], r, Infinity);
    const band = bandOf(pulse, bandsFor(pulse, spot.late ?? 0, 32));
    const [ca, cb] = waves.map((w) => (w === 'L' ? solid.cL : solid.cT)) as [number, number];
    const table = Array.from({ length: 360 }, (_, k) => {
      const [a, b] = [way(k), way(0)];
      // The first echo comes from the near side: r |a / ca + b / cb| before the middle.
      const first = -r * Math.hypot(a.dx / ca + b.dx / cb, a.dz / ca + b.dz / cb);
      return firstEcho(spot.back(a, b, band.f), band, f0, first);
    });
    return (a: number, b: number) => table[(a - b + 360) % 360] as Complex;
  }
  const u = [Math.cos(target.angle * DEG), Math.sin(target.angle * DEG)];
  const spot: Spot = faceSpot(
    solid,
    waves,
    [0, 0],
    [-(u[1] as number), u[0] as number],
    target.height,
    Infinity,
  );
  const table: (Complex | undefined)[] = new Array(360 * 360);
  return (a: number, b: number) => (table[a * 360 + b] ??= spot.back(way(a), way(b), f)[0] as Complex);
}

/**
 * The part of an echo that arrives at time `at`, at the centre frequency: the echo over the band in time, cut out
 * there by a window as long as the pulse, and divided by the same cut of the pulse alone. A hole sends a direct echo
 * and, later, waves that crept round it. At one frequency these two add or cancel by angle, but in a TFM picture
 * of a whole band they land apart: the strongest pixel sees the direct echo alone. Spectra as in Trace: a delay t
 * is exp(+2 pi i f t). A pure delay `at` gives back its own value at f0: (g / n) = exp(2 pi i f0 at).
 */
export function firstEcho(
  spectrum: readonly Complex[],
  { f, share }: { f: Float64Array; share: Float64Array },
  f0: number,
  at: number,
): Complex {
  // A filter or a bad pulse width leaves less than 1 in all (pulser.ts).
  const whole = share.reduce((s, w) => s + Math.abs(w), 0);
  const sigma = Math.sqrt(
    share.reduce((s, w, i) => s + (Math.abs(w) / whole) * ((f[i] as number) - f0) ** 2, 0),
  );
  // Half the window: three standard widths of the pulse in time.
  const half = 3 / (2 * Math.PI * sigma);
  const steps = 64;
  let [gr, gi, nr, ni] = [0, 0, 0, 0];
  for (let s = -steps; s <= steps; s++) {
    const tau = (half * s) / steps;
    const h = Math.cos((Math.PI * tau) / (2 * half)) ** 2;
    for (let k = 0; k < f.length; k++) {
      const df = (f[k] as number) - f0;
      const w = h * (share[k] as number);
      const [sr, si] = spectrum[k] as Complex;
      // The echo in time with the carrier taken out: sum of S exp(-2 pi i (f - f0) t), here at t = at + tau.
      const q = -2 * Math.PI * df * (at + tau);
      gr += w * (sr * Math.cos(q) - si * Math.sin(q));
      gi += w * (sr * Math.sin(q) + si * Math.cos(q));
      // The pulse alone, cut the same way round its own middle.
      const u = -2 * Math.PI * df * tau;
      nr += w * Math.cos(u);
      ni += w * Math.sin(u);
    }
  }
  const m = nr * nr + ni * ni;
  return [(gr * nr + gi * ni) / m, (gi * nr - gr * ni) / m];
}

/** The sound of all elements, added up by whole degrees of their way in. */
function byDegree(w: Ways, n: number, sum: Float64Array, used: number[]) {
  used.length = 0;
  for (let e = 0; e < n; e++) {
    const [re, im] = [w.re[e] as number, w.im[e] as number];
    if (!re && !im) continue;
    const deg = (Math.round(Math.atan2(w.dx[e] as number, w.dz[e] as number) / DEG) + 360) % 360;
    if (!sum[2 * deg] && !sum[2 * deg + 1]) used.push(deg);
    sum[2 * deg] = (sum[2 * deg] as number) + re;
    sum[2 * deg + 1] = (sum[2 * deg + 1] as number) + im;
  }
}

/**
 * How strong the target comes out in TFM at each place of a lattice, for one path set: | sum over i, j of
 * a_i b_j S(way_i, way_j) | times the spread along the part, at the centre frequency. Only places in the metal.
 */
export function sensitivity(
  row: ElementRow,
  there: Path,
  back: Path,
  g: Lattice,
  section: Section,
  target: Target,
  ears: Ears,
  pulse: Pulse,
  memo: Memo,
  /** Ways already found, by path and place. */
  known = new Map<string, Ways>(),
): Float32Array {
  const solid = row.e.scene.part;
  const echo = echoTable(solid, [there.at(-1) as Wave, back.at(-1) as Wave], target, pulse);
  const out = new Float32Array(g.nx * g.nz);
  const f = Float64Array.of(pulse.f0);
  const same = there.join('') === back.join('');
  const [A, B] = [new Float64Array(720), new Float64Array(720)];
  const [usedA, usedB] = [[] as number[], [] as number[]];
  for (let r = 0; r < g.nz; r++)
    for (let c = 0; c < g.nx; c++) {
      const p: Point = [g.x0 + c * g.dx, g.z0 + r * g.dz];
      if (!metalAt(section, p)) continue;
      const waysOf = (path: Path) => {
        const key = `${path.join('')} ${p[0]} ${p[1]}`;
        let w = known.get(key);
        if (!w) known.set(key, (w = waysAt(row, path, p, pulse.f0)));
        return w;
      };
      const a = waysOf(there);
      const b = same ? a : waysOf(back);
      if (!a.across || !b.across) continue;
      // Elements whose ways in are within a degree have the same echo: sums by degree first, then pairs of degrees.
      byDegree(a, row.count, A, usedA);
      byDegree(b, row.count, B, usedB);
      let [x, y] = [0, 0];
      for (const da of usedA)
        for (const db of usedB) {
          const [ar, ai, br, bi] = [A[2 * da], A[2 * da + 1], B[2 * db], B[2 * db + 1]] as [
            number,
            number,
            number,
            number,
          ];
          const [sr, si] = echo(da, db);
          const [pr, pi] = [ar * br - ai * bi, ar * bi + ai * br];
          x += pr * sr - pi * si;
          y += pr * si + pi * sr;
        }
      for (const d of usedA) A[2 * d] = A[2 * d + 1] = 0;
      for (const d of usedB) B[2 * d] = B[2 * d + 1] = 0;
      const Q = 2 / (1 / a.across + 1 / b.across);
      const [l] = alongPart(ears, Q, f, Infinity, 0, memo) as [Complex];
      out[r * g.nx + c] = Math.hypot(x, y) * Math.hypot(l[0], l[1]);
    }
  return out;
}

/** The middle value of the map in the weld, or in all the metal when there is no weld in the frame. 0: none. */
export function middleOf(map: Float32Array, g: Lattice, section: Section): number {
  const weld: number[] = [];
  const metal: number[] = [];
  for (let r = 0; r < g.nz; r++)
    for (let c = 0; c < g.nx; c++) {
      const where = metalAt(section, [g.x0 + c * g.dx, g.z0 + r * g.dz]);
      const v = map[r * g.nx + c] as number;
      if (where) metal.push(v);
      if (where === 'weld') weld.push(v);
    }
  const all = (weld.length ? weld : metal).sort((a, b) => a - b);
  return all.length ? (all[all.length >> 1] as number) : 0;
}

/**
 * Picture of a point near one place, by plane waves (PHYSICS.md 9): for a point moved by d, the pair i, j hears it
 * d . (p_i + p_j) later, so I(d) = | sum over f of G(f) A(f) B(f) |, with A(f) = sum over i of a_i exp(2 pi i f d . p_i).
 * The two sums come apart, so the cost goes with the elements, not with the pairs.
 */
export function pointSpread(a: Ways, b: Ways, pulse: Pulse) {
  const { f, share } = bandOf(pulse, 16);
  const K = f.length;
  const df = (f[1] as number) - (f[0] as number);
  const n = a.re.length;
  const sumOf = (w: Ways, dx: number, dz: number, out: Float64Array) => {
    out.fill(0);
    for (let i = 0; i < n; i++) {
      const [r0, i0] = [w.re[i] as number, w.im[i] as number];
      if (!r0 && !i0) continue;
      const late = 2 * Math.PI * (dx * (w.px[i] as number) + dz * (w.pz[i] as number));
      let [c, s] = [Math.cos(late * (f[0] as number)), Math.sin(late * (f[0] as number))];
      const [cd, sd] = [Math.cos(late * df), Math.sin(late * df)];
      for (let k = 0; k < K; k++) {
        out[2 * k] = (out[2 * k] as number) + r0 * c - i0 * s;
        out[2 * k + 1] = (out[2 * k + 1] as number) + r0 * s + i0 * c;
        [c, s] = [c * cd - s * sd, s * cd + c * sd];
      }
    }
  };
  const [A, B] = [new Float64Array(2 * K), new Float64Array(2 * K)];
  return (dx: number, dz: number) => {
    sumOf(a, dx, dz, A);
    sumOf(b, dx, dz, B);
    let [x, y] = [0, 0];
    for (let k = 0; k < K; k++) {
      const [ar, ai, br, bi] = [A[2 * k], A[2 * k + 1], B[2 * k], B[2 * k + 1]] as [
        number,
        number,
        number,
        number,
      ];
      x += (share[k] as number) * (ar * br - ai * bi);
      y += (share[k] as number) * (ar * bi + ai * br);
    }
    return Math.hypot(x, y);
  };
}

/** Size of the spot at -6 dB across (x) and in depth (z), metres. null: no sound comes here. */
export function spotSize(a: Ways, b: Ways, pulse: Pulse): { width: number; height: number } | null {
  if (!a.across || !b.across) return null;
  const at = pointSpread(a, b, pulse);
  const top = at(0, 0);
  if (!(top > 0)) return null;
  const slow = Math.max(...a.px.map((p, i) => Math.hypot(p, a.pz[i] as number)));
  // A sixteenth of a wave for each step, then a straight line between the last two.
  const step = 1 / pulse.f0 / slow / 16;
  const side = (ux: number, uz: number) => {
    let [d, before] = [0, top];
    for (let k = 1; k <= 400; k++) {
      const now = at(ux * k * step, uz * k * step);
      if (now < top / 2) return d + (step * (before - top / 2)) / (before - now);
      [d, before] = [k * step, now];
    }
    return d;
  };
  return { width: side(1, 0) + side(-1, 0), height: side(0, 1) + side(0, -1) };
}

/**
 * Grid check: how much lower the highest pixel can be than the point itself, dB, when the point lies anywhere between
 * pixels of this size. The grid moves in steps of an eighth of a pixel, both ways.
 */
export function gridLoss(a: Ways, b: Ways, pulse: Pulse, pixel: number): number {
  const at = pointSpread(a, b, pulse);
  const top = at(0, 0);
  let worst = 1;
  for (let u = 0; u < 8; u++)
    for (let v = 0; v < 8; v++) {
      const [sx, sz] = [(u * pixel) / 8, (v * pixel) / 8];
      let best = 0;
      // The pixels round the point: the highest of them is what the picture shows.
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) best = Math.max(best, at(sx + i * pixel, sz + j * pixel));
      worst = Math.min(worst, best / top);
    }
  return -20 * Math.log10(worst);
}
