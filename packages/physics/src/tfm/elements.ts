import { sectionOf, type Point, type Project, type Section } from '@ultrasim/core';
import { planGroup } from '../beams/beams.ts';
import {
  alongPart,
  bandOf,
  bandsFor,
  lateOf,
  spotsOf,
  faceSpot,
  type Ears,
  type Memo,
  type Pulse,
  type Spot,
  type Wall,
  roughLoss,
} from '../signals/echo.ts';
import { arrivalsAt, fanOf, firstTimes, type Arrival, type Fan, type Lattice } from '../beams/fan.ts';
import { fieldAt, type Emitter } from '../beams/field.ts';
import { stationsOf, type Filled, type Mute } from '../signals/probe.ts';
import { faceEcho, type Solid } from '../scatter.ts';
import { reflectorsOf, wallsOf } from '../signals/signals.ts';
import { DEG, type Wave } from '../waves.ts';

/** The waves of the legs of one way, from the probe to the place: the direct way, or with one skip. */
export type Path = readonly Wave[];
export const PATHS = [['L'], ['T'], ['L', 'L'], ['L', 'T'], ['T', 'L'], ['T', 'T']] as const satisfies Path[];

const speed = (m: Solid, w: Wave) => (w === 'L' ? m.cL : m.cT);

/** The rays of every element by itself, for every path. */
export interface ElementRow {
  e: Emitter;
  /** The elements in use, counted from 0 in the probe. */
  first: number;
  count: number;
  arrivals: (element: number, path: Path, p: Point) => Arrival[];
  /** Mean over the strips of an element of the earliest arrival of each, at every place. NaN: none comes. */
  earliest: (element: number, path: Path, g: Lattice) => Float32Array;
}
/** `dead`: numbers of elements that neither send nor hear, counted from 1. */
export function rowOf(e: Emitter, first: number, count: number, dead: readonly number[] = []): ElementRow {
  const strips = Array.from({ length: count }, (_, i) =>
    dead.includes(first + i + 1) ? [] : e.strips.filter((s) => s.element === first + i),
  );
  const fans = new Map<string, Fan[][]>();
  const fansOf = (path: Path) => {
    // A direct way is the first leg of the way that skips.
    const both = path.length === 1 ? [path[0], path[0]] : path;
    const key = both.join('');
    let all = fans.get(key);
    if (!all) {
      all = strips.map((own) => own.map((s) => fanOf(e.scene, s, both as Wave[])));
      fans.set(key, all);
    }
    return all;
  };
  return {
    e,
    first,
    count,
    arrivals(element, path, p) {
      const out: Arrival[] = [];
      const c = speed(e.scene.part, path[path.length - 1] as Wave);
      for (const fan of fansOf(path)[element] as Fan[]) arrivalsAt(fan, path.length - 1, p[0], p[1], c, out);
      return out;
    },
    earliest(element, path, g) {
      const c = speed(e.scene.part, path[path.length - 1] as Wave);
      const sum = new Float32Array(g.nx * g.nz);
      const count = new Uint8Array(sum.length);
      const own = new Float32Array(sum.length);
      for (const fan of fansOf(path)[element] as Fan[]) {
        own.fill(Infinity);
        firstTimes(fan, path.length - 1, c, g, own);
        own.forEach((t, i) => {
          if (t === Infinity) return;
          sum[i] = (sum[i] as number) + t;
          count[i] = (count[i] as number) + 1;
        });
      }
      return sum.map((s, i) => (count[i] ? s / (count[i] as number) : NaN));
    },
  };
}

/**
 * What each element hears from each other one, with the carrier taken out as in echo.ts. Only pairs with i <= j are
 * kept: the other way round it is the same (reciprocity, PHYSICS.md 9).
 */
export interface ElementData {
  count: number;
  f0: number;
  start: number;
  dt: number;
  samples: number;
  /** Pair after pair, see pairAt: real, imaginary, real, imaginary. */
  values: Float32Array;
}
/** Number of the pair i, j with i <= j. */
export const pairAt = (count: number, i: number, j: number) => i * count - (i * (i - 1)) / 2 + (j - i);
export const pairsOf = (count: number) => (count * (count + 1)) / 2;

/** Samples per period of the centre frequency. Straight lines between them are right within 0.7 % (case S21). */
const RATE = 8;
export const emptyElements = (count: number, f0: number, start: number, end: number): ElementData => {
  const dt = 1 / (RATE * f0);
  const first = Math.floor(start / dt);
  const samples = Math.max(2, Math.ceil(end / dt) - first + 1);
  return {
    count,
    f0,
    start: first * dt,
    dt,
    samples,
    values: new Float32Array(2 * samples * pairsOf(count)),
  };
};

/** Frequencies of one echo. Fewer than for beams: each echo stands in a narrower slot of time. */
const BANDS = 17;

/** Kirchhoff kernel of a flat face against both angles from its normal, worked out at whole degrees when needed. */
const kernels = new Map<string, Float64Array>();
const SIDE = 362;
function kernelOf(solid: Solid, wa: Wave, wb: Wave) {
  const key = `${solid.cL} ${solid.cT} ${wa}${wb}`;
  let t = kernels.get(key);
  if (!t) {
    if (kernels.size > 12) kernels.clear();
    kernels.set(key, (t = new Float64Array(2 * SIDE * SIDE).fill(NaN)));
  }
  const table = t;
  const way = (deg: number) => [Math.sin((deg - 180) * DEG), Math.cos((deg - 180) * DEG)] as const;
  const at = (i: number, j: number) => {
    const o = 2 * (i * SIDE + j);
    if (Number.isNaN(table[o] as number)) table.set(faceEcho(solid, wa, way(i), wb, way(j), [0, 1]), o);
    return o;
  };
  /** Both angles in degrees, 0 to 360. Puts the result in `out`. */
  return (a: number, b: number, out: Float64Array) => {
    const [i, j] = [Math.floor(a), Math.floor(b)];
    const [u, v] = [a - i, b - j];
    let [x, y] = [0, 0];
    for (let k = 0; k < 4; k++) {
      const w = (k & 1 ? u : 1 - u) * (k & 2 ? v : 1 - v);
      if (w === 0) continue;
      const o = at(i + (k & 1), j + (k >> 1));
      x += w * (table[o] as number);
      y += w * (table[o + 1] as number);
    }
    out[0] = x;
    out[1] = y;
  };
}

/** The sound of all elements at one place along one path. */
interface Lit {
  spot: number;
  path: number;
  /** Highest value of any element at the middle frequency. */
  top: number;
  /** For each element: time in slots (-1: none), and the sound at each frequency, turned back to that slot. */
  slot: Int32Array;
  sound: Float32Array;
  dx: Float64Array;
  dz: Float64Array;
  across: Float64Array;
}

function light(
  row: ElementRow,
  p: Point,
  spot: number,
  path: number,
  f: Float64Array,
  slot: number,
): Lit | null {
  const n = row.count;
  const one = { delays: new Float64Array(512), weights: ONES };
  const k = f.length;
  const lit: Lit = {
    spot,
    path,
    top: 0,
    slot: new Int32Array(n).fill(-1),
    sound: new Float32Array(2 * k * n),
    dx: new Float64Array(n),
    dz: new Float64Array(n),
    across: new Float64Array(n),
  };
  const [first, step] = [f[0] as number, (f[1] as number) - (f[0] as number)];
  for (let i = 0; i < n; i++) {
    const at = fieldAt(row.e, row.arrivals(i, PATHS[path] as Path, p), one, f);
    if (!at) continue;
    const time = Math.round(at.time / slot);
    const late = 2 * Math.PI * (at.time - time * slot);
    let [c, s] = [Math.cos(late * first), Math.sin(late * first)];
    const [cd, sd] = [Math.cos(late * step), Math.sin(late * step)];
    for (let q = 0; q < k; q++) {
      const [x, y] = [at.re[q] as number, at.im[q] as number];
      lit.sound[2 * (i * k + q)] = x * c - y * s;
      lit.sound[2 * (i * k + q) + 1] = x * s + y * c;
      [c, s] = [c * cd - s * sd, s * cd + c * sd];
    }
    lit.slot[i] = time;
    [lit.dx[i], lit.dz[i], lit.across[i]] = [at.dx, at.dz, at.across];
    const m = k >> 1;
    lit.top = Math.max(lit.top, Math.hypot(at.re[m] as number, at.im[m] as number) / Math.sqrt(at.across));
  }
  return lit.top > 0 ? lit : null;
}
const ONES = new Float64Array(512).fill(1);

/** A place, and what it throws back for each change of wave. */
export interface Source {
  p: Point;
  half: number;
  y: number;
  spot: Record<`${Wave}${Wave}`, Spot>;
  /**
   * Walls: how near a corner is, 0 to 1. A long smooth wall sounds only where it works as a mirror. Elsewhere its
   * small pieces cancel each other, so they are left out, with a soft edge. Near a corner nothing is left out.
   */
  keep?: number;
}

/** Weight of a piece of wall. `off`: 0 for a mirror, in sines of the shear wave. */
function mirrorShare(off: number, keep: number) {
  const t = (off - 0.12) / 0.2;
  const mirror = t <= 0 ? 1 : t >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * t);
  return keep + (1 - keep) * mirror;
}

/* The three loops where the time goes. They stand alone, because a browser makes small functions fast. */

/** One echo of a flat face: both sounds, the face with its phase running along it, and the sum along the part. */
function addFace(
  spectra: Float32Array,
  o: number,
  a: Float64Array,
  b: Float32Array,
  v: number,
  f: Float64Array,
  far: Float64Array,
  re: number,
  im: number,
  turns: number,
) {
  for (let k = 0; k < a.length; k += 2) {
    const x = turns * (f[k >> 1] as number);
    const q = x * x;
    const y = q < 1 ? 1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - q / 72))) : Math.sin(x) / x;
    const ar = a[k] as number;
    const ai = a[k + 1] as number;
    const br = (b[v + k] as number) * y;
    const bi = (b[v + k + 1] as number) * y;
    const fr = far[k] as number;
    const fi = far[k + 1] as number;
    const xr = ar * br - ai * bi;
    const xi = ar * bi + ai * br;
    const yr = re * fr - im * fi;
    const yi = re * fi + im * fr;
    spectra[o + k] = (spectra[o + k] as number) + xr * yr - xi * yi;
    spectra[o + k + 1] = (spectra[o + k + 1] as number) + xr * yi + xi * yr;
  }
}
/** One echo of anything else. `line`: what it throws back at each frequency. */
function addSpot(
  spectra: Float32Array,
  o: number,
  a: Float64Array,
  b: Float32Array,
  v: number,
  line: Float64Array,
  far: Float64Array,
) {
  for (let k = 0; k < a.length; k += 2) {
    const ar = a[k] as number;
    const ai = a[k + 1] as number;
    const br = b[v + k] as number;
    const bi = b[v + k + 1] as number;
    const lr = line[k] as number;
    const li = line[k + 1] as number;
    const fr = far[k] as number;
    const fi = far[k + 1] as number;
    const xr = ar * br - ai * bi;
    const xi = ar * bi + ai * br;
    const yr = lr * fr - li * fi;
    const yi = lr * fi + li * fr;
    spectra[o + k] = (spectra[o + k] as number) + xr * yr - xi * yi;
    spectra[o + k + 1] = (spectra[o + k + 1] as number) + xr * yi + xi * yr;
  }
}
/**
 * The spectra of all slots of one pair become its signal. A slot at sample m gives
 * sum over k of S(k) exp(-i w(k) (n - m) dt) for each sample n within `reach` of it, with w(k) = 2 pi (f(k) - f0).
 * That is exp(-i w(k) n dt) times a running sum of S(k) exp(i w(k) m dt) over the slots in reach, so each frequency
 * costs once for each sample, however many slots there are.
 */
function writePair(
  spectra: Float32Array,
  used: Uint8Array,
  from: number,
  wide: number,
  K: number,
  ahead: Float64Array,
  back: Float64Array,
  reach: number,
  shift: number,
  values: Float32Array,
  start: number,
  sum: Float64Array,
) {
  const samples = back.length / (2 * K);
  // Slots further apart than this never meet: each group of them is done by itself.
  const gap = Math.ceil((2 * reach) / RATE) + 1;
  let t = 0;
  while (t < wide) {
    if (!used[from + t]) {
      t++;
      continue;
    }
    const first = t;
    let last = t;
    sum.fill(0, 0, 2 * K);
    for (; t < wide && t - last <= gap; t++) {
      const p = 2 * K * (t - first + 1);
      if (!used[from + t]) {
        sum.copyWithin(p, p - 2 * K, p);
        continue;
      }
      last = t;
      used[from + t] = 0;
      const o = 2 * K * (from + t);
      const m = 2 * K * Math.min(samples - 1, Math.max(0, t * RATE - shift));
      for (let k = 0; k < 2 * K; k += 2) {
        const [r, q] = [spectra[o + k] as number, spectra[o + k + 1] as number];
        const [c, d] = [ahead[m + k] as number, ahead[m + k + 1] as number];
        sum[p + k] = (sum[p + k - 2 * K] as number) + r * c - q * d;
        sum[p + k + 1] = (sum[p + k + 1 - 2 * K] as number) + r * d + q * c;
      }
      spectra.fill(0, o, o + 2 * K);
    }
    const lowest = Math.max(0, first * RATE - shift - reach);
    const highest = Math.min(samples - 1, last * RATE - shift + reach);
    for (let n = lowest; n <= highest; n++) {
      const lo = Math.max(first, Math.ceil((n - reach + shift) / RATE));
      const hi = Math.min(last, Math.floor((n + reach + shift) / RATE));
      if (lo > hi) continue;
      const [a, b, w] = [2 * K * (hi - first + 1), 2 * K * (lo - first), 2 * K * n];
      let x = 0.0;
      let y = 0.0;
      for (let k = 0; k < 2 * K; k += 2) {
        const r = (sum[a + k] as number) - (sum[b + k] as number);
        const q = (sum[a + k + 1] as number) - (sum[b + k + 1] as number);
        const c = back[w + k] as number;
        const d = back[w + k + 1] as number;
        x += r * c - q * d;
        y += r * d + q * c;
      }
      values[2 * (start + n)] = (values[2 * (start + n)] as number) + x;
      values[2 * (start + n) + 1] = (values[2 * (start + n) + 1] as number) + y;
    }
  }
}

/**
 * Adds the echoes of some places to the element data. `pairs` says which ways in and out count together. What is more
 * than 50 dB under the strongest way is left out.
 */
export function addEchoes(
  data: ElementData,
  row: ElementRow,
  ears: Ears,
  sources: readonly Source[],
  pairs: (there: Path, back: Path) => boolean,
  memo: Memo,
  progress: (share: number) => void = () => {},
  paths: readonly number[] = PATHS.map((_, i) => i),
) {
  const { f, share } = bandOf(ears.pulse, bandsFor(ears.pulse, lateOf(sources.map((s) => s.spot.TT)), BANDS));
  const K = f.length;
  const { f0 } = ears.pulse;
  const slot = 1 / f0;
  const n = data.count;
  const solid = ears.tx.scene.part;
  const end = Math.ceil((data.start + data.samples * data.dt) / slot) + 4;
  const wide = end + 1;
  const spectra = new Float32Array(n * wide * 2 * K);
  const used = new Uint8Array(n * wide);
  // Arrival times are rounded to one period, and the rest goes into the phase of each frequency. A slot then always
  // falls on a sample, and the carrier makes whole turns. Far beyond reach of a slot its pulse is under 1e-7.
  const reach = Math.floor(0.5 / ((f[1] as number) - (f[0] as number)) / data.dt);
  const [ahead, back] = [0, 1].map(() => new Float64Array(2 * K * data.samples));
  for (let m = 0; m < data.samples; m++)
    for (let k = 0; k < K; k++) {
      const a = 2 * Math.PI * ((f[k] as number) - f0) * m * data.dt;
      (ahead as Float64Array).set([Math.cos(a), Math.sin(a)], 2 * (m * K + k));
      (back as Float64Array).set([Math.cos(a), -Math.sin(a)], 2 * (m * K + k));
    }
  const shift = Math.round(data.start / data.dt);
  const gain = f.map((v, i) => ((share[i] as number) * v) / f0);
  const kernel = new Float64Array(2);
  const line = new Float64Array(2 * K);
  const own = new Float64Array(2 * K);
  const sum = new Float64Array(2 * K * (wide + 1));
  // For each length of reflector: the sum along the part at each step of the range, 1 mm to 400 m.
  const rows = new Map<string, (Float64Array | undefined)[]>();
  const alongOf = (half: number, y: number) => {
    const key = `${half} ${y}`;
    let own = rows.get(key);
    if (!own) rows.set(key, (own = []));
    return own;
  };
  // So many places at a time that their sound fits in memory.
  const CHUNK = 1500;
  let loud = 0;
  for (let from = 0; from < sources.length; from += CHUNK) {
    const part = sources.slice(from, from + CHUNK);
    const lit = part.map((s, i) => paths.map((path) => light(row, s.p, i, path, f, slot)));
    const tops = paths.map((_, p) => Math.max(0, ...lit.map((l) => l[p]?.top ?? 0)));
    loud = Math.max(loud, ...tops.map((t) => t * t));
    const jobs: { a: Lit; b: Lit; s: Source; ta: Float64Array | null; tb: Float64Array | null }[] = [];
    lit.forEach((own, i) => {
      const s = part[i] as Source;
      const face = s.spot.LL.face;
      // Angle of each way in from the normal of the face.
      const angles = own.map((l) => {
        if (!l || !face) return null;
        const [nx, nz] = face.n;
        return Float64Array.from({ length: n }, (_, e) => {
          const [dx, dz] = [l.dx[e] as number, l.dz[e] as number];
          return Math.atan2(dx * nz - dz * nx, dx * nx + dz * nz) / DEG + 180;
        });
      });
      own.forEach((a, p) =>
        own.forEach((b, q) => {
          if (!a || !b || a.top * b.top < 3e-3 * loud) return;
          if (!pairs(PATHS[a.path] as Path, PATHS[b.path] as Path)) return;
          jobs.push({ a, b, s, ta: angles[p] ?? null, tb: angles[q] ?? null });
        }),
      );
    });
    for (let i = 0; i < n; i++) {
      for (const { a, b, s, ta, tb } of jobs) {
        const t0 = a.slot[i] as number;
        if (t0 < 0) continue;
        const [wa, wb] = [(PATHS[a.path] as Path).at(-1) as Wave, (PATHS[b.path] as Path).at(-1) as Wave];
        const spot = s.spot[`${wa}${wb}`];
        const { face } = spot;
        const look = face ? kernelOf(solid, wa, wb) : null;
        const along = alongOf(s.half, s.y);
        const [ca, cb] = [speed(solid, wa), speed(solid, wb)];
        const sinB = tb && tb.map((v) => Math.sin((v - 180) * DEG) / cb);
        const aBack = 1 / (a.across[i] as number);
        const bBack = b.across.map((v) => 1 / v);
        const angle = ta ? (ta[i] as number) : 0;
        if (face?.lit && Math.abs(angle - 180) < 90) continue;
        for (let k = 0; k < K; k++) {
          const g = (gain[k] as number) * (face ? (f[k] as number) : 1);
          own[2 * k] = (a.sound[2 * (i * K + k)] as number) * g;
          own[2 * k + 1] = (a.sound[2 * (i * K + k) + 1] as number) * g;
        }
        const sinA = face ? Math.sin((angle - 180) * DEG) / ca : 0;
        for (let j = i; j < n; j++) {
          const t1 = b.slot[j] as number;
          if (t1 < 0 || t0 + t1 >= end) continue;
          let weight = 1;
          let turns = 0;
          let far2: Float64Array | null = null;
          if (face) {
            turns = sinA + ((sinB as Float64Array)[j] as number);
            weight = s.keep === undefined ? 1 : mirrorShare(Math.abs(turns) * solid.cT, s.keep);
            if (weight === 0) continue;
            turns *= Math.PI * face.size;
          }
          // The sound along the part, for the mean range of both ways.
          const Q = 2 / (aBack + (bBack[j] as number));
          const step = Math.max(0, Math.min(1000, Math.round(Math.log(Q) / 0.02) + 345));
          let far = along[step];
          if (!far) {
            const all = alongPart(ears, Math.exp((step - 345) * 0.02), f, s.half, s.y, memo);
            along[step] = far = Float64Array.from(all.flatMap((v) => [...v]));
          }
          if (face?.rough && tb) {
            // The same loss as in faceSpot: q is the change of the slowness across the face.
            const q = Math.cos(angle * DEG) / ca + Math.cos((tb[j] as number) * DEG) / cb;
            far2 = far.map((v, m) => v * roughLoss(q, f[m >> 1] as number, face.rough as number));
          }
          const at = j * wide + t0 + t1;
          used[at] = 1;
          const o = at * 2 * K;
          const v = 2 * j * K;
          const sound = b.sound;
          if (face && look && tb) {
            look(angle, tb[j] as number, kernel);
            const half = (face.size / 2) * weight;
            addFace(
              spectra,
              o,
              own,
              sound,
              v,
              f,
              far2 ?? far,
              -(kernel[1] as number) * half,
              (kernel[0] as number) * half,
              turns,
            );
            continue;
          }
          const all = spot.back(
            { dx: a.dx[i] as number, dz: a.dz[i] as number },
            { dx: b.dx[j] as number, dz: b.dz[j] as number },
            f,
          );
          for (let k = 0; k < K; k++) line.set(all[k] as readonly [number, number], 2 * k);
          addSpot(spectra, o, own, sound, v, line, far);
        }
      }
      // All echoes of this sender go into their signals.
      const { values, samples } = data;
      for (let j = i; j < n; j++) {
        const start = samples * pairAt(n, i, j);
        writePair(
          spectra,
          used,
          j * wide,
          wide,
          K,
          ahead as Float64Array,
          back as Float64Array,
          reach,
          shift,
          values,
          start,
          sum,
        );
      }
    }
    progress(Math.min(1, (from + CHUNK) / sources.length));
  }
}

/** Where walls meet at more than five degrees. */
function cornersOf(section: Section): Point[] {
  const ends = [...section.solids.flat(), ...section.welds.flat()]
    .filter((e) => e.role !== 'fusion' && e.role !== 'side')
    .flatMap((e) => {
      // An arc leaves its chord by a quarter of its turn at each end.
      const t = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]);
      const bend = 2 * Math.atan(e.bulge);
      return [
        { p: e.a, t: t - bend },
        { p: e.b, t: t + bend },
      ];
    });
  return ends
    .filter((a) =>
      ends.some(
        (b) =>
          Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < 1e-7 &&
          Math.abs(Math.sin(a.t - b.t)) > Math.sin(5 * DEG),
      ),
    )
    .map((e) => e.p);
}

/** Places of the walls of the part. `near`: so close to a corner nothing is left out. */
export function wallSources(
  solid: Solid,
  walls: readonly Wall[],
  corners: readonly Point[],
  near: number,
): Source[] {
  const of = (w: Wall, a: Wave, b: Wave) => faceSpot(solid, [a, b], w.p, w.n, w.size, Infinity);
  const keepOf = (p: Point) => {
    const d = Math.min(Infinity, ...corners.map((c) => Math.hypot(p[0] - c[0], p[1] - c[1]))) / near;
    return d <= 1 ? 1 : d >= 2 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (d - 1));
  };
  return walls.map((w) => ({
    p: w.p,
    half: Infinity,
    y: 0,
    keep: keepOf(w.p),
    spot: { LL: of(w, 'L', 'L'), LT: of(w, 'L', 'T'), TL: of(w, 'T', 'L'), TT: of(w, 'T', 'T') },
  }));
}

/** Places of some reflectors, cut fine enough for the shear wave. */
export function flawSources(
  solid: Solid,
  shape: NonNullable<ReturnType<typeof reflectorsOf>>,
  f0: number,
): Source[] {
  return shape.parts.flatMap((r) => {
    const of = (a: Wave, b: Wave) => spotsOf(r, solid, [a, b], f0, shape.half, 'T', 1.5);
    const [LL, LT, TL, TT] = [of('L', 'L'), of('L', 'T'), of('T', 'L'), of('T', 'T')];
    return LL.map(({ p, half, y }, i) => ({
      p,
      half,
      y,
      spot: { LL: LL[i], LT: LT[i], TL: TL[i], TT: TT[i] } as Source['spot'],
    }));
  });
}

/** As in echo.ts: an echo of several walls counts at one of them only. A flaw counts whatever way the sound came. */
const wallPairs = (there: Path, back: Path) =>
  there.length === back.length || there.length === back.length + 1;
const anyPairs = () => true;

/** Everything of one TFM group that stays the same while only flaws and pictures change. */
export interface ElementArray {
  row: ElementRow;
  ears: Ears;
  pulse: Pulse;
  filled: Filled[];
  memo: Memo;
}
/** The probe of a TFM group. A word instead: it gives no signals, and this is why. */
export function arrayOf(project: Project, index: number): ElementArray | Mute {
  const group = project.groups[index];
  if (!group) return 'noBeams';
  const plan = planGroup(project, group);
  const made = stationsOf(project, group, plan);
  if (typeof made === 'string') return made;
  const station = made.stations[0];
  if (!plan.stand || !station) return 'noBeams';
  const row = rowOf(station.tx, group.first - 1, group.active, group.dead);
  const ears: Ears = {
    tx: station.tx,
    rx: station.rx ?? station.tx,
    wave: 'T',
    legs: 2,
    pulse: made.pulse,
    fansTx: [],
    fansRx: [],
  };
  return { row, ears, pulse: made.pulse, filled: made.filled, memo: new Map() };
}

/** Part m of k of the places that throw sound back: helpers each take one part, and their data are added. */
export type Share = readonly [m: number, k: number];
const shareOf = <T>(all: T[], [m, k]: Share) => all.filter((_, i) => i % k === m);

export function addWalls(
  data: ElementData,
  { row, ears, pulse, memo }: ElementArray,
  project: Project,
  progress?: (share: number) => void,
  share: Share = [0, 1],
) {
  const solid = ears.tx.scene.part;
  const end = data.start + data.samples * data.dt;
  const from = [0, row.count >> 1, row.count - 1].map(
    (i) => ears.tx.strips.find((s) => s.element === row.first + i)?.p as Point,
  );
  // An L wave straight there, and back as T, cannot come from further away.
  const far = (end * solid.cL * solid.cT) / (solid.cL + solid.cT);
  const section = sectionOf(project);
  const wave = solid.cT / pulse.f0;
  // The phase runs straight along a piece, and its sum over the piece is exact. So one wave is fine enough.
  const walls = wallsOf(section, from, far, wave);
  const sources = wallSources(solid, walls, cornersOf(section), 2.5 * wave);
  addEchoes(data, row, ears, shareOf(sources, share), wallPairs, memo, progress);
}

export function addFlaws(
  data: ElementData,
  { row, ears, pulse, memo }: ElementArray,
  project: Project,
  paths?: readonly number[],
  share: Share = [0, 1],
) {
  const section = sectionOf(project);
  for (const flaw of project.flaws) {
    const shape = reflectorsOf(section, flaw);
    if (shape)
      addEchoes(
        data,
        row,
        ears,
        shareOf(flawSources(ears.tx.scene.part, shape, pulse.f0), share),
        anyPairs,
        memo,
        undefined,
        paths,
      );
  }
}
