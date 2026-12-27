import type { Point } from '@ultrasim/core';
import {
  crossing,
  STEPS,
  tablesOf,
  type Half3,
  type Layers,
  type Pieces,
  type Source3,
} from '../beams/beam3d.ts';
import { mul, times, type Complex } from '../complex.ts';
import {
  bandOf,
  bandsFor,
  emptyTrace,
  lateOf,
  put,
  roughLoss,
  type Pulse,
  type Spot,
  type Trace,
} from './echo.ts';
import { lossAt } from '../beams/field.ts';
import { faceEcho3, type Vector } from '../scatter.ts';

/*
 * Echoes in space, for a beam that points beside the plane of the drawing: the probe is turned, or a matrix probe
 * steers its beam to the side. The rule is that of `echo.ts` (Auld 1979: PHYSICS.md 7), summed over the whole face of a
 * flaw, along the part too, with the field of `beam3d.ts`. Surface and far wall must be level.
 */

/** Where the probe stands on the drawing. */
export interface Stand3 {
  p: Point;
  ahead: Point;
  into: Point;
  way: 1 | -1;
  /** How far the probe itself is turned, radians. */
  skew: number;
  /** Along the part: the reference point of the wedge, from the place of the scan. */
  y: number;
}

/** A place on the section, and how far it reaches along the part. */
export type Spot3 = Spot & {
  /** A piece of a face that looks along the part, as a transverse crack: its sizes along x and z. */
  flat?: readonly [number, number];
};

/** The beam at one place, one value for each frequency, turned back by the mean time. */
interface At3 {
  re: Float64Array;
  im: Float64Array;
  time: number;
  /** Direction of the sound and of its movement: x, along the part, z. */
  d: Vector;
  u: Vector;
}

const sinc = (x: number) => (Math.abs(x) < 1e-6 ? 1 : Math.sin(x) / x);

type Tables = ReturnType<typeof tablesOf>;
/**
 * The sound of each element at one place, before its delay and weight: the same for every beam that shares the elements.
 * sound: for each element re and im at each frequency. mean: for each element `WIDE` sums over its pieces.
 */
interface Ways {
  sound: Float64Array;
  mean: Float64Array;
  /** Did any sound arrive? */
  any: boolean;
}
/** In `mean`: strength, and times the strength the time, the way in the part, the direction and the movement. */
const WIDE = 9;
/**
 * The ways from one half of the probe to a place in the frame of the probe. leg: how many times the sound met a wall
 * before. This is the slow part, and beams that use the same elements share it.
 */
function waysTo(
  pieces: Pieces,
  layers: Layers,
  tables: Tables,
  leg: number,
  [x, y, depth]: Vector,
  f: Float64Array,
  into: Ways,
): Ways | null {
  const { above, wall, foot } = layers;
  const { c, c1, top, through, back } = tables;
  // The part folded open: an odd leg comes up from the far wall.
  const up = leg % 2 === 1;
  const last = up ? (wall as number) - depth : depth;
  if (last < 1e-6) return null;
  const z = leg * (wall ?? 0) + last;
  const { at, element, sides } = pieces;
  const [[ux, uy, uh], [vx, vy, vh]] = sides;
  const count = element.length;
  const { sound, mean } = into;
  sound.fill(0);
  mean.fill(0);
  const n = f.length;
  const [f0, mid, end] = [f[0] as number, f[n >> 1] as number, f[n - 1] as number];
  const df = n > 1 ? (f[1] as number) - f0 : 0;
  into.any = false;
  let t = 0.5;
  for (let s = 0; s < count; s++) {
    const ax = x - (at[4 * s] as number);
    const ay = y - (at[4 * s + 1] as number);
    const h = at[4 * s + 2] as number;
    const far = Math.sqrt(ax * ax + ay * ay);
    let p: number;
    let cos2: number;
    let r2: number;
    let late: number;
    let spread: number;
    if (above) {
      t = crossing(far, h, z, c1, c, t);
      p = (t * top) / Math.sqrt(1 + t * t);
      const cos1 = Math.sqrt(1 - p * p * c1 * c1);
      cos2 = Math.sqrt(1 - p * p * c * c);
      const r1 = h / cos1;
      r2 = z / cos2;
      if (foot) {
        const from = (at[4 * s] as number) + (far > 0 ? (ax / far) * r1 * p * c1 : 0);
        if (from < foot[0] || from > foot[1]) continue;
      }
      late = (h * cos1) / c1 + (z * cos2) / c + p * far;
      const g = c / c1;
      spread = 1 / Math.sqrt((r1 + ((g * cos1 * cos1) / (cos2 * cos2)) * r2) * (r1 + g * r2));
    } else {
      r2 = Math.sqrt(far * far + z * z);
      p = far / r2 / c;
      cos2 = z / r2;
      late = r2 / c;
      spread = 1 / r2;
    }
    const q = (p / top) * STEPS;
    const k = Math.min(STEPS, Math.floor(q));
    const v = q - k;
    let re = (through[2 * k] as number) * (1 - v) + (through[2 * k + 2] as number) * v;
    let im = (through[2 * k + 1] as number) * (1 - v) + (through[2 * k + 3] as number) * v;
    if (leg && back) {
      const br = (back[2 * k] as number) * (1 - v) + (back[2 * k + 2] as number) * v;
      const bi = (back[2 * k + 1] as number) * (1 - v) + (back[2 * k + 3] as number) * v;
      for (let m = 0; m < leg; m++) [re, im] = [re * br - im * bi, re * bi + im * br];
    }
    const [cx, cy] = far > 0 ? [ax / far, ay / far] : [1, 0];
    const size = ((at[4 * s + 3] as number) * spread) / c1;
    const e = element[s] as number;
    into.any = true;
    // The sum over a face starts a quarter turn early: -i / wavelength (Rayleigh).
    const [ar, ai] = [im * size, -re * size];
    // Half the turn of the phase from edge to edge of the piece, for 1 Hz, both ways across it. The sound of a flat
    // piece to one side changes slowly with the frequency: a curve through three of them.
    const down = Math.sqrt(Math.max(0, 1 / (c1 * c1) - p * p));
    const b = Math.PI * (p * (cx * ux + cy * uy) - down * uh);
    const d = Math.PI * (p * (cx * vx + cy * vy) - down * vh);
    const one = sinc(b * f0) * sinc(d * f0);
    let [slope, bend] = [0, 0];
    if (n > 2) {
      const two = sinc(b * mid) * sinc(d * mid);
      slope = (two - one) / (mid - f0);
      bend = ((sinc(b * end) * sinc(d * end) - two) / (end - mid) - slope) / (end - f0);
    }
    // One sine and cosine serve all frequencies.
    const a = 2 * Math.PI * late;
    let [cos, sin] = [Math.cos(a * f0), Math.sin(a * f0)];
    const [stepC, stepS] = [Math.cos(a * df), Math.sin(a * df)];
    for (let i = 0, o = 2 * n * e; i < n; i++, o += 2) {
      const hz = f0 + i * df;
      const w = one + (hz - f0) * (slope + bend * (hz - mid));
      sound[o] = (sound[o] as number) + (ar * cos - ai * sin) * w;
      sound[o + 1] = (sound[o + 1] as number) + (ar * sin + ai * cos) * w;
      const next = cos * stepC - sin * stepS;
      sin = sin * stepC + cos * stepS;
      cos = next;
    }
    const strong = size * Math.sqrt(re * re + im * im);
    const sin2 = p * c;
    const deep = up ? -cos2 : cos2;
    const o = WIDE * e;
    mean[o] = (mean[o] as number) + strong;
    mean[o + 1] = (mean[o + 1] as number) + strong * late;
    mean[o + 2] = (mean[o + 2] as number) + strong * r2;
    mean[o + 3] = (mean[o + 3] as number) + strong * sin2 * cx;
    mean[o + 4] = (mean[o + 4] as number) + strong * sin2 * cy;
    mean[o + 5] = (mean[o + 5] as number) + strong * deep;
    // Shear moves square to its way, in the upright plane through it: (dz, -dx) of PHYSICS.md 5.2.
    mean[o + 6] = (mean[o + 6] as number) + strong * deep * cx;
    mean[o + 7] = (mean[o + 7] as number) + strong * deep * cy;
    mean[o + 8] = (mean[o + 8] as number) - strong * sin2;
  }
  return into;
}

/** Weight and turn of each element for each frequency: the law of one beam as numbers to multiply with. */
function lawOf({ delays, weights }: Half3, f: Float64Array): Float64Array {
  const law = new Float64Array(2 * f.length * weights.length);
  weights.forEach((weight, e) =>
    f.forEach((hz, i) => {
      const a = 2 * Math.PI * (delays[e] as number) * hz;
      law[2 * (e * f.length + i)] = weight * Math.cos(a);
      law[2 * (e * f.length + i) + 1] = weight * Math.sin(a);
    }),
  );
  return law;
}

/** The field of one beam: the elements added up with their delays and weights. */
function fieldOf(
  { sound, mean }: Ways,
  { delays, weights }: Half3,
  law: Float64Array,
  { loss, wave }: Layers,
  f: Float64Array,
): At3 | null {
  let [sum, time, way] = [0, 0, 0];
  const v = [0, 0, 0, 0, 0, 0];
  const n = f.length;
  const [re, im] = [new Float64Array(n), new Float64Array(n)];
  for (let e = 0; e < weights.length; e++) {
    const weight = weights[e] as number;
    const o = WIDE * e;
    const strong = weight * (mean[o] as number);
    if (!strong) continue;
    sum += strong;
    time += weight * (mean[o + 1] as number) + strong * (delays[e] as number);
    way += weight * (mean[o + 2] as number);
    for (let k = 0; k < 6; k++) v[k] = (v[k] as number) + weight * (mean[o + 3 + k] as number);
    for (let i = 0, q = 2 * n * e; i < n; i++, q += 2) {
      // Plain numbers: this is the innermost loop, and pairs of numbers cost time here.
      const ar = sound[q] as number;
      const ai = sound[q + 1] as number;
      const br = law[q] as number;
      const bi = law[q + 1] as number;
      re[i] = (re[i] as number) + ar * br - ai * bi;
      im[i] = (im[i] as number) + ar * bi + ai * br;
    }
  }
  if (!sum) return null;
  time /= sum;
  // Turned back by the mean time.
  for (let i = 0; i < n; i++) {
    const a = -2 * Math.PI * time * (f[i] as number);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const [x, y] = [re[i] as number, im[i] as number];
    re[i] = x * cos - y * sin;
    im[i] = x * sin + y * cos;
  }
  if (loss)
    for (let i = 0; i < n; i++) {
      const left = 10 ** (-((way / sum) * lossAt(loss, f[i] as number)) / 20);
      re[i] = (re[i] as number) * left;
      im[i] = (im[i] as number) * left;
    }
  const unit = (a: number, b: number, d: number): Vector => {
    const l = Math.hypot(a, b, d) || 1;
    return [a / l, b / l, d / l];
  };
  const [dx, dy, dz, mx, my, mz] = v as [number, number, number, number, number, number];
  const d = unit(dx, dy, dz);
  return { re, im, time, d, u: wave === 'L' ? d : unit(mx, my, mz) };
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * What a piece `dy` long throws back. Faces are exact within the Kirchhoff rule. Holes and tips of cracks have a flat
 * formula only: it gets the part of both waves that runs and moves across the edge, and the shorter wave count there.
 * The echo of a line met aslant grows by 1 / cos, as the Kirchhoff sum over it shows.
 */
function backOf(spot: Spot3, layers: Layers, a: At3, b: At3, f: Float64Array, dy: number): Complex[] {
  const { part, wave } = layers;
  const c = wave === 'L' ? part.cL : part.cT;
  const { face, flat } = spot;
  if (face) {
    const n: Vector = flat ? [0, 1, 0] : [face.n[0], 0, face.n[1]];
    if (face.lit && dot(a.d, n) >= 0) return Array.from(f, () => [0, 0]);
    const size = flat ? flat[0] * flat[1] : face.size;
    const k = mul(faceEcho3(part, wave, a.d, a.u, b.d, b.u, n), [0, size / 2]);
    const over = (v: Vector) => (Math.PI * (dot(a.d, v) + dot(b.d, v))) / c;
    const one = flat ? flat[0] * over([1, 0, 0]) : face.size * over([face.n[1], 0, -face.n[0]]);
    const two = flat ? flat[1] * over([0, 0, 1]) : dy * over([0, 1, 0]);
    const q = over(n) / Math.PI;
    return Array.from(f, (hz) =>
      times(k, hz * sinc(one * hz) * sinc(two * hz) * roughLoss(q, hz, face.rough ?? 0)),
    );
  }
  const plane = ({ d }: At3) => Math.hypot(d[0], d[2]);
  // In steps, so that the exact series of a hole is worked out for a few sizes only.
  const cos = Math.max(0.05, Math.round(100 * Math.sqrt(plane(a) * plane(b))) / 100);
  const way = ({ d }: At3) => ({
    dx: d[0] / (plane({ d } as At3) || 1),
    dz: d[2] / (plane({ d } as At3) || 1),
  });
  const [va, vb] = [way(a), way(b)];
  const moves = ({ u }: At3, v: typeof va) =>
    wave === 'L' ? u[0] * v.dx + u[2] * v.dz : u[0] * v.dz - u[2] * v.dx;
  const share = (moves(a, va) * moves(b, vb)) / cos;
  const turnY = (Math.PI * dy * (a.d[1] + b.d[1])) / c;
  const back = spot.back(va, vb, cos === 1 ? f : f.map((hz) => hz * cos));
  return back.map((v, i) => times(v, share * sinc(turnY * (f[i] as number))));
}

/** Beams that send from the same elements, with pulse, clock and walls. */
export interface Ears3 {
  sources: readonly Source3[];
  stand: Stand3;
  /** Thickness, where the far wall is level. null: only the first leg is followed. */
  wall: number | null;
  legs: number;
  pulse: Pulse;
}

type Slots = Map<number, { re: Float64Array; im: Float64Array }>;

/**
 * For each beam one trace for each place of the probe. centres: where the middle of the reflector lies along the part,
 * seen from the probe, evenly spaced and falling. pairs: which legs count, as in `echo.ts`. starts: time of the first
 * sample of each beam. null in the answer: nothing comes back at that place. A reflector without end needs one place.
 */
export function echoes3(
  { sources, stand, wall, legs, pulse }: Ears3,
  spots: readonly Spot3[],
  centres: readonly number[],
  pairs: (i: number, j: number) => boolean,
  starts: readonly number[],
  length: number,
  progress: (share: number) => void = () => {},
): (Trace | null)[][] {
  const [source] = sources;
  if (!source) return [];
  const { own, c, f: f0 } = source;
  const layers: Layers = { ...source.layers, wall };
  const tables = tablesOf(layers);
  // Weak echoes are what is left when strong ones cancel, and need many frequencies: 48 is within 0.11 dB of 112.
  // Walls are settled with 24.
  const walls = spots.every(({ face, half }) => face && half === Infinity);
  const { f, share } = bandOf(pulse, bandsFor(pulse, lateOf(spots) + 3 / f0, walls ? 24 : 48));
  const n = f.length;
  const df = (f[1] as number) - (f[0] as number);
  const slot = 3 / f0;
  const most = wall === null ? 1 : legs;
  const [cs, sn] = [Math.cos(stand.skew), Math.sin(stand.skew)];
  const { p, ahead, into, way } = stand;
  /** From the drawing, y along the part, into the frame of the probe. */
  const local = (q: Point, along: number): Vector => {
    const y = along - stand.y;
    const [rx, rz] = [q[0] - p[0], q[1] - p[1]];
    const x = way * (rx * ahead[0] + rz * ahead[1]);
    return [x * cs + y * sn, y * cs - x * sn, rx * into[0] + rz * into[1]];
  };
  const world = ([x, y, z]: Vector): Vector => {
    const s = way * (x * cs - y * sn);
    return [s * ahead[0] + z * into[0], x * sn + y * cs, s * ahead[1] + z * into[1]];
  };
  const middle = Float64Array.of(f0);
  // The sending half and the receiving one. A probe with one side does both.
  const halves = own.length > 1 ? [0, 1] : [0];
  const [ways, laws] = [new Map<Float64Array, Ways[][]>(), new Map<Float64Array, Map<Half3, Float64Array>>()];
  /** Follows the rays to a place. Then `beamAt` gives the field there for any beam. */
  const goTo = (q: Vector, hz: Float64Array) => {
    let room = ways.get(hz);
    if (!room) {
      room = halves.map((h) => {
        const elements = (own[h] as Half3).weights.length;
        return Array.from({ length: most }, () => ({
          sound: new Float64Array(2 * hz.length * elements),
          mean: new Float64Array(WIDE * elements),
          any: false,
        }));
      });
      ways.set(hz, room);
      laws.set(hz, new Map(sources.flatMap((s) => s.own.map((half) => [half, lawOf(half, hz)] as const))));
    }
    const law = laws.get(hz) as Map<Half3, Float64Array>;
    const found = halves.map((h) =>
      ((room as Ways[][])[h] as Ways[]).map((w, leg) =>
        waysTo((own[h] as Half3).pieces, layers, tables, leg, q, hz, w),
      ),
    );
    return (s: Source3) => {
      const [a, b] = halves.map((h) =>
        (found[h] as (Ways | null)[]).map((w) => {
          const half = s.own[h] as Half3;
          return w && w.any ? fieldOf(w, half, law.get(half) as Float64Array, layers, hz) : null;
        }),
      );
      return [a as (At3 | null)[], (b ?? a) as (At3 | null)[]] as const;
    };
  };
  const top = (v: (At3 | null)[]) =>
    v.reduce((m, a) => (a ? Math.max(m, Math.hypot(a.re[0] as number, a.im[0] as number)) : m), 0);

  // Everything is laid out in columns along the part. The window of a flaw moves over them with the probe.
  const count = centres.length;
  const step = count > 1 ? (centres[0] as number) - (centres[1] as number) : 0;
  const lowest = centres.at(-1) ?? 0;
  const wave = c / f0;
  // Further to the side than this the sound comes too late for the trace.
  const far = ((length + Math.max(...starts)) * c) / 2;
  interface Lane {
    spot: Spot3;
    y0: number;
    dy: number;
    columns: number;
    /** Columns from one place of the probe to the next, and how many lie before a flaw. */
    jump: number;
    wide: number;
  }
  // An endless face comes in many pieces side by side: every fourth one is looked at, and stands for its neighbours.
  const skip = walls ? 4 : 1;
  const lanes = spots.map((spot): Lane => {
    const { half, y } = spot;
    if (half === 0) return { spot, y0: lowest + y, dy: step, columns: count, jump: 1, wide: 1 };
    if (half === Infinity) {
      const [x, , z] = local(spot.p, 0);
      const reach = 0.6 * Math.hypot(x, z * most) + 10e-3;
      const columns = 2 * Math.ceil(reach / ((skip > 1 ? 1.2 : 0.8) * wave));
      return { spot, y0: -reach, dy: (2 * reach) / columns, columns, jump: 0, wide: columns };
    }
    const fine = step > 0 ? step / Math.ceil(step / (wave / 2.5)) : (2 * half) / Math.ceil((5 * half) / wave);
    const wide = (2 * half) / fine;
    const jump = step > 0 ? Math.round(step / fine) : 0;
    return {
      spot,
      y0: lowest + y - half,
      dy: fine,
      columns: (count - 1) * jump + Math.ceil(wide - 1e-9),
      jump,
      wide,
    };
  });
  const placeOf = ({ spot, y0, dy }: Lane, j: number) =>
    local(spot.p, spot.half === 0 ? y0 + j * dy : y0 + (j + 0.5) * dy);

  // A coarse look at one frequency first: only the places that the beam reaches are worked out in full.
  const COARSE = 1.5 * wave;
  /** Strength of an echo from a place at the middle frequency, for each beam. */
  const strength = (q: Vector) => {
    const beamAt = goTo(q, middle);
    return sources.map((s) => {
      const [a, b] = beamAt(s);
      return top(a) * top(b);
    });
  };
  const nothing = sources.map(() => 0);
  const looks = lanes.map((lane, l) => {
    const every = Math.max(1, lane.dy > 0 ? Math.floor(COARSE / lane.dy) : 1);
    const length = l % skip ? 0 : Math.ceil(lane.columns / every) + 1;
    return {
      every,
      loud: Array.from({ length }, (_, i) => {
        const q = placeOf(lane, Math.min(lane.columns - 1, i * every));
        return Math.abs(q[1]) > far ? nothing : strength(q);
      }),
    };
  });
  progress(0.2);
  // Weaker than this against the middle of the beam: not worth a sum. Walls are many, and a noise hides them sooner.
  const deep = 0.8 * (wall ?? 30e-3);
  const floors = sources.map((s, b) => {
    const axis = deep * Math.tan(s.angle);
    const q: Vector = [s.exit[0] + axis * Math.cos(s.steer), s.exit[1] + axis * Math.sin(s.steer), deep];
    const loudest = looks.reduce((m, { loud }) => loud.reduce((x, v) => Math.max(x, v[b] as number), m), 0);
    return Math.max(1e-3 * loudest, (skip > 1 ? 2e-3 : 1e-4) * (strength(q)[b] as number));
  });
  const sums = sources.map(() => Array.from({ length: count }, (): Slots => new Map()));
  const add = (to: Slots, at: number, re: Float64Array, im: Float64Array, part: number) => {
    let sum = to.get(at);
    if (!sum) to.set(at, (sum = { re: new Float64Array(n), im: new Float64Array(n) }));
    for (let k = 0; k < n; k++) {
      sum.re[k] = (sum.re[k] as number) + (re[k] as number) * part;
      sum.im[k] = (sum.im[k] as number) + (im[k] as number) * part;
    }
  };
  lanes.forEach((lane, l) => {
    const { spot, dy, columns, jump, wide, y0 } = lane;
    const { every } = looks[l] as (typeof looks)[number];
    const near = [l - (l % skip), l - (l % skip) + skip].flatMap((k) => (looks[k] ? [looks[k].loud] : []));
    const point = spot.half === 0;
    const endless = spot.half === Infinity;
    for (let j = 0; j < columns; j++) {
      const i = j / every;
      const around = near.flatMap((v) =>
        [Math.floor(i), Math.ceil(i)].map((k) => v[Math.min(v.length - 1, k)] as number[]),
      );
      // Walls: the mean of the four looks around it. Flaws are small, so for them the strongest one counts.
      const heard = sources.filter((_, b) => {
        const all = around.map((v) => v[b] as number);
        const v = skip > 1 ? all.reduce((x, y) => x + y, 0) / all.length : Math.max(...all);
        return v > (floors[b] as number);
      });
      if (!heard.length) continue;
      const beamAt = goTo(placeOf(lane, j), f);
      // An endless reflector fades out where the sum over it is cut.
      const rim = endless ? 1 - Math.abs(y0 + (j + 0.5) * dy) / -y0 : 1;
      const fade = rim < 0.3 ? 0.5 - 0.5 * Math.cos((Math.PI * rim) / 0.3) : 1;
      for (const beam of heard) {
        const to = sums[sources.indexOf(beam)] as Slots[];
        const [A, B] = beamAt(beam);
        A.forEach((a0, s) =>
          B.forEach((b0, r) => {
            if (!a0 || !b0 || !pairs(s, r)) return;
            const a = { ...a0, d: world(a0.d), u: world(a0.u) };
            const b = a0 === b0 ? a : { ...b0, d: world(b0.d), u: world(b0.u) };
            const back = backOf(spot, layers, a, b, f, point ? 0 : dy);
            const time = a.time + b.time;
            const at = Math.round(time / slot);
            const late = 2 * Math.PI * (time - at * slot);
            let turned: Complex = [Math.cos(late * (f[0] as number)), Math.sin(late * (f[0] as number))];
            const next: Complex = [Math.cos(late * df), Math.sin(late * df)];
            const [re, im] = [new Float64Array(n), new Float64Array(n)];
            const weight = (point ? 1 : dy) * fade;
            for (let k = 0; k < n; k++) {
              const [ar, ai, br, bi] = [a.re[k], a.im[k], b.re[k], b.im[k]] as [
                number,
                number,
                number,
                number,
              ];
              const v = mul(mul([ar * br - ai * bi, ar * bi + ai * br], back[k] as Complex), turned);
              const g = (weight * (share[k] as number) * (f[k] as number)) / f0;
              re[k] = v[0] * g;
              im[k] = v[1] * g;
              turned = mul(turned, next);
            }
            if (endless) return add(to[0] as Slots, at, re, im, 1);
            // The probe at place k sees the columns from (count - 1 - k) jump on.
            const first = Math.max(0, Math.ceil((j - wide + 1e-9) / Math.max(1, jump)));
            const final = jump ? Math.min(count - 1, Math.floor(j / jump)) : 0;
            for (let m = point ? j : jump ? first : 0; m <= (point ? j : final); m++) {
              const inside = point ? 1 : Math.min(1, wide - (j - m * jump));
              if (inside > 0) add(to[count - 1 - m] as Slots, at, re, im, inside);
            }
          }),
        );
      }
    }
    progress(0.2 + (0.8 * (l + 1)) / lanes.length);
  });
  return sums.map((places, b) =>
    places.map((slots) => {
      if (!slots.size) return null;
      const trace = emptyTrace(pulse, starts[b] as number, length);
      for (const [at, { re, im }] of slots) put(trace, f0, f, re, im, at * slot);
      return trace;
    }),
  );
}
