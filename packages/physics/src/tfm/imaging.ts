import type { Group } from '@ultrasim/core';
import { pairAt, type ElementData } from './elements.ts';
import { flatDelays, type Element } from '../beams/law.ts';
import { realPart, samplesAt, tfmRows, type Pixels } from './tfm.ts';
import { DEG } from '../waves.ts';

/** How the signals of the elements are added into a picture. */
export interface Sum {
  method: Group['method'];
  /** false: the wave itself is shown, not its height. */
  envelope: boolean;
  /** PCI: signals this low have no phase worth counting. */
  floor: number;
  /** PWI: firing delays of each flat wave, in samples, one for each element. */
  waves: Float64Array[];
}
export const plainSum: Sum = { method: 'tfm', envelope: true, floor: 0, waves: [] };

/** Samples per period of the centre frequency, as in elements.ts. */
const RATE = 8;
const pairOf = (n: number, i: number, j: number) => pairAt(n, Math.min(i, j), Math.max(i, j));

/** Delays of the flat waves of a PWI group, in samples. Angles that the wedge cannot send are left out. */
export function flatWaves(
  group: Group,
  elements: readonly Element[],
  c1: number,
  c2: number,
  dt: number,
): Float64Array[] {
  const count = Math.floor((group.angleTo - group.angleFrom) / group.angleStep + 1e-9) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, k) => group.angleFrom + k * group.angleStep)
    .filter((a) => Math.abs((Math.sin(a * DEG) * c1) / c2) < 1)
    .map((a) => Float64Array.from(flatDelays(elements, a, null, c1, c2), (t) => t / dt));
}

/**
 * What each element hears of one flat wave: the sum over the senders, each late by its delay. The data hold the wave
 * with its carrier taken out, so a delay also turns it: v'(s) = sum over i of v_i(s - d_i) exp(2 pi i d_i / RATE).
 */
function heardOf(data: ElementData, delays: Float64Array) {
  const { count: n, samples, values } = data;
  const long = samples + Math.ceil(Math.max(...delays)) + 1;
  const out = new Float32Array(2 * long * n);
  for (let i = 0; i < n; i++) {
    const d = delays[i] as number;
    const [c, s] = [Math.cos((2 * Math.PI * d) / RATE), Math.sin((2 * Math.PI * d) / RATE)];
    const k0 = Math.ceil(d);
    const w = k0 - d;
    for (let j = 0; j < n; j++) {
      const base = 2 * samples * pairOf(n, i, j);
      const to = 2 * long * j;
      for (let k = 0; k < samples - 1; k++) {
        const o = base + 2 * k;
        const re = (values[o] as number) * (1 - w) + (values[o + 2] as number) * w;
        const im = (values[o + 1] as number) * (1 - w) + (values[o + 3] as number) * w;
        const at = to + 2 * (k + k0);
        out[at] = (out[at] as number) + re * c - im * s;
        out[at + 1] = (out[at + 1] as number) + re * s + im * c;
      }
    }
  }
  return { long, out };
}

/**
 * Rows of a picture by any of the methods. The tables are in samples (inSamples), as for tfmRows.
 *
 * SAFT: each element hears only itself, I = | sum over i of h_ii(2 t_i) |.
 * PCI: TFM of the phase alone, I = | sum of h / |h| | over the number of pairs (Camacho et al. 2009).
 * PWI: I = | sum over waves a and receivers j of s_aj(T_a + t_j) | (Le Jeune et al. 2016). T_a, the moment the flat
 * wave passes, is the first of d_i + t_i over the elements (Huygens). A place that the wave passes by, so that an end
 * of the array would be first, gets nothing from it.
 */
export function imageRows(
  data: ElementData,
  there: Float32Array,
  back: Float32Array,
  both: boolean,
  g: Pixels,
  sum: Sum = plainSum,
  from = 0,
  to = g.height,
): Float32Array {
  if (sum.method === 'tfm') return tfmRows(data, there, back, both, g, from, to, sum.envelope);
  const { count: n, samples, values } = data;
  const out = new Float32Array(g.width * (to - from));
  const [a, b] = [new Float64Array(n), new Float64Array(n)];
  let [x, y] = [0, 0];
  /** Adds the signal that starts at `base`, at sample s. */
  const add = (data: Float32Array, base: number, last: number, s: number, unit: boolean) => {
    if (!(s >= 0 && s < last)) return;
    const k = s | 0;
    const w = s - k;
    const o = base + 2 * k;
    let re = (data[o] as number) * (1 - w) + (data[o + 2] as number) * w;
    let im = (data[o + 1] as number) * (1 - w) + (data[o + 3] as number) * w;
    if (unit) {
      const h = Math.hypot(re, im) + sum.floor;
      if (h === 0) return;
      [re, im] = [re / h, im / h];
    }
    const t = (-2 * Math.PI * s) / RATE;
    const [c, d] = [Math.cos(t), Math.sin(t)];
    x += re * c - im * d;
    y += re * d + im * c;
  };
  const each = (work: () => void) => {
    for (let iz = from; iz < to; iz++)
      for (let ix = 0; ix < g.width; ix++) {
        samplesAt(there, g, ix, iz, n, a);
        samplesAt(back, g, ix, iz, n, b);
        [x, y] = [0, 0];
        work();
        const o = (iz - from) * g.width + ix;
        re[o] = (re[o] as number) + x;
        im[o] = (im[o] as number) + y;
      }
  };
  const [re, im] = [new Float64Array(out.length), new Float64Array(out.length)];
  let share = 1;
  if (sum.method === 'saft')
    each(() => {
      for (let i = 0; i < n; i++)
        add(values, 2 * samples * pairOf(n, i, i), samples - 1, (a[i] as number) + (b[i] as number), false);
    });
  else if (sum.method === 'pci') {
    share = 1 / (n * n);
    each(() => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          add(values, 2 * samples * pairOf(n, i, j), samples - 1, (a[i] as number) + (b[j] as number), true);
    });
  } else
    for (const delays of sum.waves) {
      const { long, out: heard } = heardOf(data, delays);
      each(() => {
        let [first, at] = [Infinity, -1];
        for (let i = 0; i < n; i++) {
          const t = (a[i] as number) + (delays[i] as number);
          if (t < first) [first, at] = [t, i];
        }
        if (at > 0 && at < n - 1)
          for (let j = 0; j < n; j++) add(heard, 2 * long * j, long - 1, first + (b[j] as number), false);
      });
    }
  for (let i = 0; i < out.length; i++)
    out[i] =
      share *
      (sum.envelope
        ? Math.hypot(re[i] as number, im[i] as number)
        : realPart(re[i] as number, im[i] as number, data));
  return out;
}

/**
 * The surface as the array finds it by itself: every element sends straight down and hears the first echo of the
 * surface after t = 2 h / v, read at the sampling rate. A straight line through the first and the last height gives
 * angle and height, so a probe that leans or stands too high is put right (adaptive TFM). A flat surface only.
 */
export function foundSurface(
  real: { angle: number; height: number },
  {
    velocity,
    pitch,
    elements,
    sampling,
  }: { velocity: number; pitch: number; elements: number; sampling: number },
): { angle: number; height: number } {
  const row = (elements - 1) * pitch;
  const read = (h: number) => (Math.round(((2 * h) / velocity) * sampling) / sampling) * (velocity / 2);
  const first = read(real.height);
  const last = read(real.height + row * Math.sin(real.angle * DEG));
  return { angle: Math.asin(Math.min(1, Math.max(-1, (last - first) / row))) / DEG, height: first };
}
