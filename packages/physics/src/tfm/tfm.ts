import { metalAt, sectionOf, type Group, type Point, type Project } from '@ultrasim/core';
import type { ElementData, ElementRow, Path } from './elements.ts';
import type { Lattice } from '../beams/fan.ts';
import type { Wave } from '../waves.ts';

/** A path set: the way there and the way back, each in the order of travel (PHYSICS.md 9). */
export interface View {
  there: Path;
  back: Path;
}
export const viewOf = (name: string): View => {
  const [there, back] = name.split('-').map((p) => [...p] as Wave[]) as [Wave[], Wave[]];
  return { there, back };
};
const same = (a: Path, b: Path) => a.length === b.length && a.every((w, i) => w === b[i]);

/** The pixels of a picture, and the places where arrival times are worked out: every `step` pixels, 0.5 mm at most. */
export interface Pixels {
  left: number;
  top: number;
  pixel: number;
  width: number;
  height: number;
  step: number;
  nodesX: number;
  nodesZ: number;
}
export function pixelsOf(
  {
    frameLeft,
    frameRight,
    frameTop,
    frameBottom,
    pixel,
  }: Pick<Group, 'frameLeft' | 'frameRight' | 'frameTop' | 'frameBottom' | 'pixel'>,
  most = 0.5e-3,
): Pixels {
  const width = Math.max(1, Math.round((frameRight - frameLeft) / pixel));
  const height = Math.max(1, Math.round((frameBottom - frameTop) / pixel));
  const step = Math.max(1, Math.floor(most / pixel + 1e-9));
  return {
    left: frameLeft,
    top: frameTop,
    pixel,
    width,
    height,
    step,
    nodesX: Math.ceil((width - 1) / step) + 1,
    nodesZ: Math.ceil((height - 1) / step) + 1,
  };
}
/** Middle of a pixel. */
export const pixelAt = (g: Pixels, ix: number, iz: number): Point => [
  g.left + (ix + 0.5) * g.pixel,
  g.top + (iz + 0.5) * g.pixel,
];

/**
 * Earliest arrival time from each element to each place of the grid along a path, seconds: element after element,
 * row after row. Not a number: no ray comes there. One ring of places round those that rays reach is filled by a
 * straight line through its two neighbours, so that pixels at a wall have times too.
 */
export function timesOf(row: ElementRow, path: Path, g: Pixels): Float32Array {
  const nodes = g.nodesX * g.nodesZ;
  const out = new Float32Array(row.count * nodes).fill(NaN);
  for (let e = 0; e < row.count; e++) {
    const own = out.subarray(e * nodes, (e + 1) * nodes);
    own.set(row.earliest(e, path, latticeOf(g)));
    fillRing(own, g.nodesX, g.nodesZ);
  }
  return out;
}

/** The places where times are worked out: every `step` pixels from the middle of the first one. */
export const latticeOf = (g: Pixels): Lattice => ({
  x0: g.left + g.pixel / 2,
  dx: g.step * g.pixel,
  nx: g.nodesX,
  z0: g.top + g.pixel / 2,
  dz: g.step * g.pixel,
  nz: g.nodesZ,
});

function fillRing(t: Float32Array, nx: number, nz: number) {
  const was = t.slice();
  const at = (x: number, z: number) =>
    x < 0 || z < 0 || x >= nx || z >= nz ? NaN : (was[z * nx + x] as number);
  for (let z = 0; z < nz; z++)
    for (let x = 0; x < nx; x++) {
      if (!Number.isNaN(at(x, z))) continue;
      let [sum, count] = [0, 0];
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const [a, b] = [at(x + dx, z + dz), at(x + 2 * dx, z + 2 * dz)];
        if (Number.isNaN(a) || Number.isNaN(b)) continue;
        sum += 2 * a - b;
        count++;
      }
      if (count) t[z * nx + x] = sum / count;
    }
}

/** Times as samples of the element data, less half its start: a pair then meets at the sum of both. */
export const inSamples = (times: Float32Array, data: Pick<ElementData, 'start' | 'dt'>) =>
  times.map((t) => (t - data.start / 2) / data.dt);

/**
 * Of every element, the sample at the middle of a pixel: straight lines between the four places round it. NaN where
 * one of them has no time. The GPU does the same (tfmGpu.ts).
 */
export function samplesAt(
  table: Float32Array,
  g: Pixels,
  ix: number,
  iz: number,
  n: number,
  out: Float64Array,
) {
  const nodes = g.nodesX * g.nodesZ;
  const nx = g.nodesX;
  const [fx, fz] = [ix / g.step, iz / g.step];
  const [x0, z0] = [Math.min(Math.floor(fx), nx - 1), Math.min(Math.floor(fz), g.nodesZ - 1)];
  const [x1, z1] = [Math.min(x0 + 1, nx - 1), Math.min(z0 + 1, g.nodesZ - 1)];
  const [u, v] = [fx - x0, fz - z0];
  for (let e = 0; e < n; e++) {
    const o = e * nodes;
    out[e] =
      (table[o + z0 * nx + x0] as number) * (1 - u) * (1 - v) +
      (table[o + z0 * nx + x1] as number) * u * (1 - v) +
      (table[o + z1 * nx + x0] as number) * (1 - u) * v +
      (table[o + z1 * nx + x1] as number) * u * v;
  }
}

/** Samples per period of the centre frequency, as in elements.ts. */
const RATE = 8;
/**
 * TFM on the processor (PHYSICS.md 9, Holmes et al. 2005): I = | sum over i, j of h_ij(t_i + t_j) |, with h the
 * analytic signal. The carrier taken out of the data comes back as exp(-2 pi i f0 t): at sample s that is
 * exp(-2 pi i s / RATE). With the same path both ways, each pair counts twice and the data hold one half
 * (reciprocity). Rows `from` to `to` only. The tables are in samples (inSamples).
 */
export function tfmRows(
  data: ElementData,
  there: Float32Array,
  back: Float32Array,
  both: boolean,
  g: Pixels,
  from = 0,
  to = g.height,
  envelope = true,
): Float32Array {
  const n = data.count;
  const out = new Float32Array(g.width * (to - from));
  // Pixels in tiles, and each pair over a whole tile: its samples then stay in the cache of the processor.
  const T = TILE * TILE;
  const tile = {
    a: new Float64Array(T * n),
    b: new Float64Array(T * n),
    ca: new Float64Array(T * n),
    sa: new Float64Array(T * n),
    cb: new Float64Array(T * n),
    sb: new Float64Array(T * n),
    x: new Float64Array(T),
    y: new Float64Array(T),
    sx: new Float64Array(T),
    sy: new Float64Array(T),
  };
  const one = new Float64Array(n);
  for (let z0 = from; z0 < to; z0 += TILE)
    for (let x0 = 0; x0 < g.width; x0 += TILE) {
      const [w, h] = [Math.min(TILE, g.width - x0), Math.min(TILE, to - z0)];
      const count = w * h;
      for (let p = 0; p < count; p++) {
        const [ix, iz] = [x0 + (p % w), z0 + Math.floor(p / w)];
        for (const [table, s, c, d] of [
          [there, tile.a, tile.ca, tile.sa],
          [back, tile.b, tile.cb, tile.sb],
        ] as const) {
          samplesAt(table, g, ix, iz, n, one);
          for (let e = 0; e < n; e++) {
            const turn = (-2 * Math.PI * (one[e] as number)) / RATE;
            [s[e * T + p], c[e * T + p], d[e * T + p]] = [one[e] as number, Math.cos(turn), Math.sin(turn)];
          }
        }
      }
      tile.x.fill(0);
      tile.y.fill(0);
      // The turn of element i is the same for all j: the sum over j first, then one turn for all of it.
      for (let i = 0; i < n; i++) {
        tile.sx.fill(0);
        tile.sy.fill(0);
        for (let j = both ? i : 0; j < n; j++) {
          const pair = i <= j ? pairOf(n, i, j) : pairOf(n, j, i);
          addPair(data.values, data.samples, pair, i * T, j * T, count, both && j > i ? 2 : 1, tile);
        }
        turnOf(i * T, count, tile);
      }
      for (let p = 0; p < count; p++)
        // Without the envelope: the wave itself, its real part.
        out[(z0 - from + Math.floor(p / w)) * g.width + x0 + (p % w)] = envelope
          ? Math.hypot(tile.x[p] as number, tile.y[p] as number)
          : realPart(tile.x[p] as number, tile.y[p] as number, data);
    }
  return out;
}
/** The wave itself. The tables count from the start of the data, so the carrier up to there still has to be turned. */
export function realPart(x: number, y: number, { start, f0 }: Pick<ElementData, 'start' | 'f0'>): number {
  const turn = -2 * Math.PI * f0 * start;
  return Math.abs(x * Math.cos(turn) - y * Math.sin(turn));
}
const TILE = 16;
const pairOf = (count: number, i: number, j: number) => i * count - (i * (i - 1)) / 2 + (j - i);

/** One pair over all pixels of a tile, in a small function of its own, which the engine makes fast. */
function addPair(
  values: Float32Array,
  samples: number,
  pair: number,
  oi: number,
  oj: number,
  count: number,
  weight: number,
  t: Tile,
) {
  const { a, b, cb, sb, sx, sy } = t;
  const base = 2 * samples * pair;
  const last = samples - 1;
  for (let p = 0; p < count; p++) {
    const s = (a[oi + p] as number) + (b[oj + p] as number);
    // Not a number also fails here.
    if (!(s >= 0 && s < last)) continue;
    const k = s | 0;
    const w = s - k;
    const o = base + 2 * k;
    const v0 = values[o] as number;
    const v1 = values[o + 1] as number;
    const re = v0 + ((values[o + 2] as number) - v0) * w;
    const im = v1 + ((values[o + 3] as number) - v1) * w;
    const c = (cb[oj + p] as number) * weight;
    const d = (sb[oj + p] as number) * weight;
    sx[p] = (sx[p] as number) + re * c - im * d;
    sy[p] = (sy[p] as number) + re * d + im * c;
  }
}

interface Tile {
  a: Float64Array;
  b: Float64Array;
  ca: Float64Array;
  sa: Float64Array;
  cb: Float64Array;
  sb: Float64Array;
  x: Float64Array;
  y: Float64Array;
  sx: Float64Array;
  sy: Float64Array;
}
/** Adds the sum over j of element i, turned by the turn of i. */
function turnOf(oi: number, count: number, { ca, sa, x, y, sx, sy }: Tile) {
  for (let p = 0; p < count; p++) {
    const [c, d, u, v] = [ca[oi + p] as number, sa[oi + p] as number, sx[p] as number, sy[p] as number];
    // Nothing came: element i has no time here, and its turn is not a number.
    if (u === 0 && v === 0) continue;
    x[p] = (x[p] as number) + u * c - v * d;
    y[p] = (y[p] as number) + u * d + v * c;
  }
}

/** The times of one path set, and whether both ways are the same path. */
export function viewTimes(row: ElementRow, view: View, g: Pixels, known = new Map<string, Float32Array>()) {
  const get = (p: Path) => {
    const key = p.join('');
    let t = known.get(key);
    if (!t) known.set(key, (t = timesOf(row, p, g)));
    return t;
  };
  return { there: get(view.there), back: get(view.back), both: same(view.there, view.back) };
}

/** 1 for pixels in the metal, 0 elsewhere. */
export function metalMask(project: Project, g: Pixels): Uint8Array {
  const section = sectionOf(project);
  const out = new Uint8Array(g.width * g.height);
  for (let iz = 0; iz < g.height; iz++)
    for (let ix = 0; ix < g.width; ix++)
      out[iz * g.width + ix] = metalAt(section, pixelAt(g, ix, iz)) ? 1 : 0;
  return out;
}
