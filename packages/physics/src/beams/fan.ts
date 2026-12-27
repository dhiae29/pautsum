import type { Point } from '@ultrasim/core';
import { mul, size2, times, type Complex } from '../complex.ts';
import { atInterface, type Medium } from '../interface.ts';
import { inClad, meet, type Metal } from '../trace.ts';
import { DEG, type Wave } from '../waves.ts';

/** A narrow strip of the probe face, so narrow that its sound spreads like that of a line. */
export interface Strip {
  p: Point;
  /** Straight out of the face of the element, length 1. */
  out: Point;
  /** Size along the drawing plane and half the size across it. */
  width: number;
  half: number;
  /** Counted from 0. */
  element: number;
}

/** Where the strips stand and what the sound meets. */
export interface Scene {
  metal: Metal;
  part: Medium;
  /** The metal beyond the bond line. Its loss is taken as that of the part. */
  clad?: Medium | null;
  /** Wedge or water. null: the element lies on the part. */
  wedge: Medium | null;
  /** Reference direction into the part, length 1, near the probe. */
  into: Point;
  /** The sound may leave the wedge between these two places only (positions along `ahead`). null: not known. */
  foot: { p: Point; ahead: Point; from: number; to: number } | null;
  /** True: the same sound in every direction. For a probe of which only the exit point is known. */
  plain: boolean;
}

/**
 * What each ray carries on one leg. At its start: place, direction, length, time, and the sum of speed x length that
 * rules the spread across the drawing (across). Amplitude (re, im). Way travelled before as L and as T (farL, farT).
 * Width x sin / speed of the strip (wide). 1 when usable (ok). Rays with another `way` met other walls.
 */
const F = {
  ax: 0,
  az: 1,
  dx: 2,
  dz: 3,
  length: 4,
  time: 5,
  across: 6,
  re: 7,
  im: 8,
  farL: 9,
  farT: 10,
  wide: 11,
  ok: 12,
  way: 13,
  count: 14,
} as const;

/** Rays of one strip on one leg. */
interface Sheet {
  rays: Float64Array;
  /** Angle between neighbouring rays at the strip. */
  step: Float64Array;
  /** For each ray x, z, w: x px + z pz + w is how far a point p lies beside it. Not a number: no ray. */
  beside: Float64Array;
  wave: Wave;
  /** Only with a clad: the same leg after it crossed the bond line once and twice. */
  more?: Sheet[];
  /** Speed on this sheet, when it is not that of the part. */
  own?: number;
}
export interface Fan {
  strip: Strip;
  sheets: Sheet[];
}

const EDGE = 88;
const STEP = 0.5;

/** Reflection at a free wall and the way through the couplant, kept for each quarter degree. */
const tables = new Map<string, Float64Array>();
function table(key: string, make: (angle: number) => Complex): (angle: number) => Complex {
  let t = tables.get(key);
  if (!t) {
    if (tables.size > 200) tables.clear();
    t = new Float64Array(2 * 362);
    for (let i = 0; i < 362; i++) t.set(make(Math.min(89.95, i / 4) * DEG), 2 * i);
    tables.set(key, t);
  }
  const v = t;
  return (angle) => {
    const at = Math.min(90, angle / DEG) * 4;
    const i = 2 * Math.floor(at);
    const f = at - i / 2;
    return [
      (v[i] as number) * (1 - f) + (v[i + 2] as number) * f,
      (v[i + 1] as number) * (1 - f) + (v[i + 3] as number) * f,
    ];
  };
}

/**
 * Sound of a force square to the free surface of a solid, against direction (PHYSICS.md 5.3: Miller and Pursey 1954,
 * as coded in arim). Angle in radians from the normal.
 */
export function contactDirectivity(
  wave: Wave,
  angle: number,
  { cL, cT }: { cL: number; cT: number },
): Complex {
  const K2 = (cL / cT) ** 2;
  const s = Math.sin(angle);
  const root = (x: number): Complex => (x >= 0 ? [Math.sqrt(x), 0] : [0, Math.sqrt(-x)]);
  const F0 = (x2: number): Complex => {
    const r = mul(root(x2 - 1), root(x2 - K2));
    const a = (2 * x2 - K2) ** 2;
    return [a - 4 * x2 * r[0], -4 * x2 * r[1]];
  };
  const over = (a: Complex, b: Complex): Complex => {
    const d = size2(b);
    return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
  };
  if (wave === 'L') {
    // sqrt(x - 1) sqrt(x - K2) with both below zero is minus the root of the product.
    const r = Math.sqrt(Math.max(0, (1 - s * s) * (K2 - s * s)));
    return [((K2 - 2 * s * s) * Math.cos(angle)) / ((2 * s * s - K2) ** 2 + 4 * s * s * r), 0];
  }
  return over(times(root(K2 * s * s - 1), K2 ** 1.25 * Math.sin(2 * angle)), F0(K2 * s * s));
}

/**
 * Rays of one strip, followed from wall to wall (PHYSICS.md 5.2). `waves`: the wave on each leg in the part. The
 * amplitude holds the way through the couplant and every reflection; the spreading comes later from the distance
 * between neighbouring rays.
 */
export function fanOf(scene: Scene, strip: Strip, waves: readonly Wave[]): Fan {
  const { metal, part, clad = null, wedge, into, foot } = scene;
  const speed = (w: Wave) => (w === 'L' ? part.cL : part.cT);
  const first = waves[0] as Wave;
  const c = speed(first);
  const n = Math.round((2 * EDGE) / STEP) + 1;
  const launch = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const s = Math.sin((-EDGE + k * STEP) * DEG);
    launch[k] = wedge ? Math.asin(Math.max(-1, Math.min(1, (s * wedge.cL) / c))) : (-EDGE + k * STEP) * DEG;
  }
  const step = new Float64Array(n);
  for (let k = 0; k + 1 < n; k++) step[k] = (launch[k + 1] as number) - (launch[k] as number);
  const sheet = (wave: Wave, own?: number): Sheet => ({
    rays: new Float64Array(n * F.count),
    step,
    beside: new Float64Array(3 * n).fill(NaN),
    wave,
    ...(own && { own }),
  });
  // The first and the last piece of a leg lie in the part, the middle one in the clad.
  const sheets = waves.map((wave): Sheet => ({
    ...sheet(wave),
    ...(clad && { more: [sheet(wave, wave === 'L' ? clad.cL : clad.cT), sheet(wave)] }),
  }));
  const ahead: Point = [into[1], -into[0]];
  const key = `${part.cL} ${part.cT}`;

  for (let k = 0; k < n; k++) {
    const angle = launch[k] as number;
    let [x, z] = strip.p;
    let dx = Math.sin(angle) * ahead[0] + Math.cos(angle) * into[0];
    let dz = Math.sin(angle) * ahead[1] + Math.cos(angle) * into[1];
    const wide = strip.width * Math.abs(dx * strip.out[1] - dz * strip.out[0]);
    if (dx * strip.out[0] + dz * strip.out[1] <= 0) continue;
    let time = 0;
    let across = 0;
    let amp: Complex;
    let way = 0;
    if (wedge) {
      const hit = meet(metal.free, x, z, dx, dz);
      if (!hit || (hit.role !== 'scan' && hit.role !== 'back' && hit.role !== 'bore')) continue;
      if (foot) {
        const at = (hit.p[0] - foot.p[0]) * foot.ahead[0] + (hit.p[1] - foot.p[1]) * foot.ahead[1];
        if (at < foot.from - 1e-6 || at > foot.to + 1e-6) continue;
      }
      // Axes of the interface: along the wall with the ray, and into the part.
      const deep = dx * hit.nx + dz * hit.nz;
      const side = Math.sign(deep);
      const [tx, tz] = [-hit.nz, hit.nx];
      const along = dx * tx + dz * tz;
      const p = Math.abs(along) / wedge.cL;
      if (p * c >= 1) continue;
      const cos2 = Math.sqrt(1 - p * p * c * c);
      const through = table(`t ${wedge.rho} ${wedge.cL} ${wedge.cT} ${part.rho} ${key} ${first}`, (a) => {
        const { amplitude } = atInterface(wedge, part, 'L', Math.sin(a) / wedge.cL);
        return first === 'L' ? amplitude.TL : amplitude.TT;
      });
      // A shear wave counts its movement to one side. In mirrored axes that side is the other one.
      const mirrored = (Math.sign(along) || 1) * side < 0;
      const T = through(Math.asin(Math.min(1, Math.abs(along))));
      amp = times(T, Math.sqrt(cos2 / Math.abs(deep)) * (first === 'T' && mirrored ? -1 : 1));
      time = hit.s / wedge.cL;
      across = hit.s * wedge.cL;
      [x, z] = hit.p;
      const s2 = along * (c / wedge.cL);
      dx = s2 * tx + cos2 * side * hit.nx;
      dz = s2 * tz + cos2 * side * hit.nz;
      way = hit.index + 1;
    } else if (scene.plain) amp = [1, 0];
    else {
      amp = contactDirectivity(first, Math.abs(angle), part);
      if (first === 'T' && angle < 0) amp = times(amp, -1);
    }
    let [farL, farT] = [0, 0];
    let beyondBond = !!clad && inClad(metal, [x, z]);
    for (let leg = 0; leg < waves.length; leg++) {
      const wave = waves[leg] as Wave;
      let here = beyondBond && clad ? clad : part;
      let v = wave === 'L' ? here.cL : here.cT;
      let hit = meet(metal.free, x, z, dx, dz);
      const own = sheets[leg] as Sheet;
      const at = k * F.count;
      const keep = ({ rays, beside }: Sheet, length: number | null) => {
        if (length !== null) beside.set([-dz, dx, dz * x - dx * z], 3 * k);
        rays[at + F.ax] = x;
        rays[at + F.az] = z;
        rays[at + F.dx] = dx;
        rays[at + F.dz] = dz;
        rays[at + F.length] = length ?? 0;
        rays[at + F.time] = time;
        rays[at + F.across] = across;
        rays[at + F.re] = amp[0];
        rays[at + F.im] = amp[1];
        rays[at + F.farL] = farL;
        rays[at + F.farT] = farT;
        rays[at + F.wide] = wide / (wedge?.cL ?? c);
        rays[at + F.ok] = length === null ? 0 : 1;
        rays[at + F.way] = way;
      };
      let piece = beyondBond ? 1 : 0;
      const sheetOf = (i: number) => (i ? own.more?.[i - 1] : own);
      for (let line = clad && meet(metal.bond, x, z, dx, dz); hit && line && line.s < hit.s;) {
        keep(sheetOf(piece++) as Sheet, line.s);
        const beyond = here === part ? (clad as Medium) : part;
        const [from, was] = [here, v];
        const through = table(`b ${[from, beyond].map((m) => [m.rho, m.cL, m.cT])} ${wave}`, (a) => {
          const { amplitude } = atInterface(from, beyond, wave, Math.sin(a) / was, true);
          return wave === 'L' ? amplitude.TL : amplitude.TT;
        });
        const straight = dx * line.nx + dz * line.nz;
        const along = dx * -line.nz + dz * line.nx;
        time += line.s / v;
        across += line.s * v;
        if (wave === 'L') farL += line.s;
        else farT += line.s;
        here = beyond;
        beyondBond = !beyondBond;
        v = wave === 'L' ? here.cL : here.cT;
        const s2 = along * (v / was);
        [x, z] = line.p;
        // Past the critical angle nothing goes on. No leg crosses more than twice.
        if (Math.abs(s2) >= 1 || !sheetOf(piece)) {
          hit = null;
          break;
        }
        const cos2 = Math.sqrt(1 - s2 * s2);
        const T = through(Math.asin(Math.min(1, Math.abs(along))));
        amp = times(mul(amp, T), Math.sqrt(cos2 / Math.abs(straight)));
        dx = s2 * -line.nz + cos2 * Math.sign(straight) * line.nx;
        dz = s2 * line.nx + cos2 * Math.sign(straight) * line.nz;
        hit = meet(metal.free, x, z, dx, dz);
        line = meet(metal.bond, x, z, dx, dz);
      }
      const last = sheetOf(piece);
      if (last) keep(last, hit?.s ?? null);
      if (!hit || hit.role === 'side' || leg + 1 === waves.length) break;
      const next = waves[leg + 1] as Wave;
      const out = next === 'L' ? here.cL : here.cT;
      const deep = dx * hit.nx + dz * hit.nz;
      const side = Math.sign(deep);
      const [tx, tz] = [-hit.nz, hit.nx];
      const along = dx * tx + dz * tz;
      const s2 = along * (out / v);
      if (Math.abs(s2) >= 1) break;
      const cos2 = Math.sqrt(1 - s2 * s2);
      const back = table(`r ${here.cL} ${here.cT} ${wave}${next}`, (a) => {
        const { amplitude } = atInterface({ ...here, rho: 1 }, null, wave, Math.sin(a) / v);
        return next === 'L' ? amplitude.RL : amplitude.RT;
      });
      const mirrored = (Math.sign(along) || 1) * side < 0;
      const R = back(Math.asin(Math.min(1, Math.abs(along))));
      amp = times(mul(amp, R), Math.sqrt(cos2 / Math.abs(deep)) * (wave !== next && mirrored ? -1 : 1));
      time += hit.s / v;
      across += hit.s * v;
      if (wave === 'L') farL += hit.s;
      else farT += hit.s;
      [x, z] = hit.p;
      dx = s2 * tx - cos2 * side * hit.nx;
      dz = s2 * tz - cos2 * side * hit.nz;
      way = way * 4096 + hit.index + 1;
    }
  }
  return { strip, sheets };
}

/** The sound of one strip at one point. */
export interface Arrival {
  strip: Strip;
  time: number;
  /** Amplitude without the spread across the drawing, which needs `across`. */
  re: number;
  im: number;
  across: number;
  farL: number;
  farT: number;
  wide: number;
  dx: number;
  dz: number;
}

/**
 * Sound of a strip that comes to a point on one leg. Between two rays the arrival time is that of a curved front, and
 * the amplitude follows from the distance of the two rays. A point can be met more than once, after a curved wall.
 */
export function arrivalsAt(fan: Fan, leg: number, x: number, z: number, speed: number, into: Arrival[]) {
  const sheet = fan.sheets[leg] as Sheet;
  onSheet(fan.strip, sheet, x, z, speed, into);
  for (const s of sheet.more ?? []) onSheet(fan.strip, s, x, z, s.own ?? speed, into);
}

function onSheet(strip: Strip, sheet: Sheet, x: number, z: number, speed: number, into: Arrival[]) {
  const { rays, step, beside, wave } = sheet;
  const n = step.length;
  const get = (i: number) => rays[i] as number;
  let before = NaN;
  for (let k = 0; k < n; k++) {
    const off =
      (beside[3 * k] as number) * x + (beside[3 * k + 1] as number) * z + (beside[3 * k + 2] as number);
    const last = before;
    before = off;
    // The point lies between this ray and the one before it: on two sides of them.
    if (!(last * off <= 0) || last === 0) continue;
    const at = k * F.count;
    const was = at - F.count;
    if (rays[at + F.way] !== rays[was + F.way]) continue;
    const gap = Math.abs(last) + Math.abs(off);
    if (gap === 0) continue;
    const f = Math.abs(last) / gap;
    const go = (x - get(at + F.ax)) * get(at + F.dx) + (z - get(at + F.az)) * get(at + F.dz);
    const goWas = (x - get(was + F.ax)) * get(was + F.dx) + (z - get(was + F.az)) * get(was + F.dz);
    const along = goWas * (1 - f) + go * f;
    if (along <= 1e-6 || along > get(was + F.length) * (1 - f) + get(at + F.length) * f + 1e-6) continue;
    const mix = (i: number) => get(was + i) * (1 - f) + get(at + i) * f;
    // Both rays carry a flat front. The real one is curved: it arrives a little later when the rays part.
    const bend = get(was + F.dx) * get(at + F.dz) - get(was + F.dz) * get(at + F.dx);
    const curve = (Math.abs(last * off) * Math.abs(bend)) / (2 * gap * speed);
    const opens = Math.sign(bend) === Math.sign(off - last) ? -1 : 1;
    const tube = Math.sqrt((step[k - 1] as number) / gap) * strip.width;
    const dx = mix(F.dx);
    const dz = mix(F.dz);
    const l = Math.hypot(dx, dz);
    into.push({
      strip,
      time:
        (get(was + F.time) + goWas / speed) * (1 - f) + (get(at + F.time) + go / speed) * f + opens * curve,
      re: mix(F.re) * tube,
      im: mix(F.im) * tube,
      across: mix(F.across) + along * speed,
      farL: mix(F.farL) + (wave === 'L' ? along : 0),
      farT: mix(F.farT) + (wave === 'T' ? along : 0),
      wide: mix(F.wide),
      dx: dx / l,
      dz: dz / l,
    });
  }
}

/** Places in rows: x of column i is x0 + i dx, z of row j is z0 + j dz. */
export interface Lattice {
  x0: number;
  dx: number;
  nx: number;
  z0: number;
  dz: number;
  nz: number;
}
/**
 * Earliest arrival on one leg at every place of a lattice, written into `into` where it is earlier (start it with
 * Infinity). The same time as arrivalsAt, which must change with it (test in fan.test.ts). Each two rays next to each
 * other paint only the places between them, row by row: much faster than asking every ray for every place.
 */
export function firstTimes(fan: Fan, leg: number, speed: number, g: Lattice, into: Float32Array) {
  const { rays, beside } = fan.sheets[leg] as Sheet;
  const n = rays.length / F.count;
  const get = (i: number) => rays[i] as number;
  const xs = new Float64Array(4);
  const zs = new Float64Array(4);
  for (let k = 1; k < n; k++) {
    const at = k * F.count;
    const was = at - F.count;
    if (rays[at + F.way] !== rays[was + F.way]) continue;
    const [la, lb] = [get(was + F.length), get(at + F.length)];
    if (la <= 0 && lb <= 0) continue;
    xs.set([
      get(was + F.ax),
      get(at + F.ax),
      get(at + F.ax) + lb * get(at + F.dx),
      get(was + F.ax) + la * get(was + F.dx),
    ]);
    zs.set([
      get(was + F.az),
      get(at + F.az),
      get(at + F.az) + lb * get(at + F.dz),
      get(was + F.az) + la * get(was + F.dz),
    ]);
    const top = Math.max(0, Math.ceil((Math.min(...zs) - g.z0) / g.dz - 1e-9));
    const bottom = Math.min(g.nz - 1, Math.floor((Math.max(...zs) - g.z0) / g.dz + 1e-9));
    for (let r = top; r <= bottom; r++) {
      const z = g.z0 + r * g.dz;
      // Where this row crosses the hull of the four corners: all lines between two corners.
      let [lo, hi] = [Infinity, -Infinity];
      for (let a = 0; a < 4; a++)
        for (let b = a + 1; b < 4; b++) {
          const [za, zb] = [zs[a] as number, zs[b] as number];
          if ((za - z) * (zb - z) > 0) continue;
          const [xa, xb] = [xs[a] as number, xs[b] as number];
          const x = za === zb ? null : xa + ((xb - xa) * (z - za)) / (zb - za);
          lo = Math.min(lo, x ?? Math.min(xa, xb));
          hi = Math.max(hi, x ?? Math.max(xa, xb));
        }
      const c0 = Math.max(0, Math.ceil((lo - g.x0) / g.dx - 1e-9));
      const c1 = Math.min(g.nx - 1, Math.floor((hi - g.x0) / g.dx + 1e-9));
      for (let c = c0; c <= c1; c++) {
        const x = g.x0 + c * g.dx;
        const last =
          (beside[3 * k - 3] as number) * x +
          (beside[3 * k - 2] as number) * z +
          (beside[3 * k - 1] as number);
        const off =
          (beside[3 * k] as number) * x + (beside[3 * k + 1] as number) * z + (beside[3 * k + 2] as number);
        if (!(last * off <= 0) || last === 0) continue;
        const gap = Math.abs(last) + Math.abs(off);
        if (gap === 0) continue;
        const f = Math.abs(last) / gap;
        const go = (x - get(at + F.ax)) * get(at + F.dx) + (z - get(at + F.az)) * get(at + F.dz);
        const goWas = (x - get(was + F.ax)) * get(was + F.dx) + (z - get(was + F.az)) * get(was + F.dz);
        const along = goWas * (1 - f) + go * f;
        if (along <= 1e-6 || along > la * (1 - f) + lb * f + 1e-6) continue;
        const bend = get(was + F.dx) * get(at + F.dz) - get(was + F.dz) * get(at + F.dx);
        const curve = (Math.abs(last * off) * Math.abs(bend)) / (2 * gap * speed);
        const opens = Math.sign(bend) === Math.sign(off - last) ? -1 : 1;
        const time =
          (get(was + F.time) + goWas / speed) * (1 - f) + (get(at + F.time) + go / speed) * f + opens * curve;
        const i = r * g.nx + c;
        if (time < (into[i] as number)) into[i] = time;
      }
    }
  }
}
