import {
  fromTemplate,
  newGroup,
  withKind,
  LIBRARY,
  type Group,
  type Probe,
  type Project,
} from '@ultrasim/core';
import { describe, expect, it, vi } from 'vitest';
import {
  arrayOf,
  emptyElements,
  gridLoss,
  addFlaws,
  sensitivity,
  spotSize,
  inSamples,
  pairAt,
  pixelsOf,
  tfmRows,
  timesOf,
  type ElementArray,
  type ElementData,
  type Pixels,
} from '../src/index.ts';

vi.setConfig({ testTimeout: 120_000 });

/** An array of `count` elements, 0.6 mm apart, 5 MHz, 60 %, right on a thick steel block. L waves. */
function onBlock(count: number): { project: Project; array: ElementArray; middle: number } {
  const p = fromTemplate('plate', 'T');
  const probe = LIBRARY.find((e) => e.record.name === 'Example array 5 MHz 64 elements')?.record as Probe;
  const group: Group = {
    ...withKind(newGroup('1', probe), 'tfm'),
    wave: 'L',
    offset: 0,
    first: 1,
    active: count,
  };
  const project: Project = {
    ...p,
    part: { kind: 'plate', thickness: 0.2, width: 1 },
    weld: { kind: 'square', rootGap: 0, capHeight: 0, rootHeight: 0, hiLo: 0, haz: 0 },
    groups: [group],
  } as Project;
  const array = arrayOf(project, 0);
  if (typeof array === 'string') throw new Error(array);
  const x = array.row.e.strips.filter((s) => s.element < count).map((s) => s.p[0]);
  return { project, array, middle: (Math.min(...x) + Math.max(...x)) / 2 };
}

/**
 * Element data of a point that throws back the same in every direction: the pulse of the probe with height 1 at the
 * time of the straight way there and back, for every pair (PHYSICS.md 9: uniform weights, no directivity).
 */
function pointData(array: ElementArray, at: readonly [number, number]): ElementData {
  const { row, pulse } = array;
  const c = row.e.scene.part.cL;
  const middle = (e: number) => {
    const own = row.e.strips.filter((s) => s.element === row.first + e);
    return own.reduce((m, s) => m + s.p[0] / own.length, 0);
  };
  const t = Array.from({ length: row.count }, (_, e) => Math.hypot(at[0] - middle(e), at[1]) / c);
  const data = emptyElements(row.count, pulse.f0, Math.min(...t) * 2 - 2e-6, Math.max(...t) * 2 + 2e-6);
  const sigma = (pulse.bandwidth * pulse.f0) / (2 * Math.sqrt(2 * Math.log(2)));
  const width = 1 / (2 * Math.PI * sigma);
  for (let i = 0; i < row.count; i++)
    for (let j = i; j < row.count; j++) {
      const tau = (t[i] as number) + (t[j] as number);
      const o = 2 * data.samples * pairAt(row.count, i, j);
      // RF = g(t - tau) cos(2 pi f0 (t - tau)) = Re(v exp(-2 pi i f0 t)) with v = g exp(2 pi i f0 tau).
      const [c0, s0] = [Math.cos(2 * Math.PI * pulse.f0 * tau), Math.sin(2 * Math.PI * pulse.f0 * tau)];
      for (let k = 0; k < data.samples; k++) {
        const g = Math.exp(-((data.start + k * data.dt - tau) ** 2) / (2 * width * width));
        data.values[o + 2 * k] = g * c0;
        data.values[o + 2 * k + 1] = g * s0;
      }
    }
  return data;
}

/** A picture of a small frame, with arrival times at every pixel. */
function picture(
  array: ElementArray,
  data: ElementData,
  frame: Pick<Group, 'frameLeft' | 'frameRight' | 'frameTop' | 'frameBottom' | 'pixel'>,
) {
  const g: Pixels = pixelsOf(frame, frame.pixel);
  const t = inSamples(timesOf(array.row, ['L'], g), data);
  return { g, image: tfmRows(data, t, t, true, g) };
}

/** Full width at half height of a line of values with its peak inside. */
function width(v: Float32Array, step: number): number {
  let top = 0;
  v.forEach((x, i) => (x > (v[top] as number) ? (top = i) : 0));
  const half = (v[top] as number) / 2;
  const side = (way: number) => {
    let i = top;
    while ((v[i + way] as number) > half) i += way;
    const [a, b] = [v[i] as number, v[i + way] as number];
    return (i - top + (way * (a - half)) / (a - b)) * step * way;
  };
  return side(1) + side(-1);
}

describe('TFM of a point', () => {
  it('S20 shows the point where it is, within half a pixel of 0.05 mm', () => {
    const { array, middle } = onBlock(64);
    const at = [middle + 5e-3, 40e-3] as const;
    const data = pointData(array, at);
    const pixel = 0.05e-3;
    const { g, image } = picture(array, data, {
      frameLeft: at[0] - 1e-3,
      frameRight: at[0] + 1e-3,
      frameTop: at[1] - 1e-3,
      frameBottom: at[1] + 1e-3,
      pixel,
    });
    let top = 0;
    image.forEach((x, i) => (x > (image[top] as number) ? (top = i) : 0));
    const [x, z] = [
      g.left + ((top % g.width) + 0.5) * pixel,
      g.top + (Math.floor(top / g.width) + 0.5) * pixel,
    ];
    expect(Math.abs(x - at[0])).toBeLessThanOrEqual(pixel / 2 + 1e-9);
    expect(Math.abs(z - at[1])).toBeLessThanOrEqual(pixel / 2 + 1e-9);
  });
  it('S21 has the published size at -6 dB, within 2 %', () => {
    for (const [count, dx, z, lateral, axial] of [
      [32, 0, 30e-3, 1.694e-3, 0.885e-3],
      [64, 5e-3, 40e-3, 1.173e-3, 0.902e-3],
    ] as const) {
      const { array, middle } = onBlock(count);
      const at = [middle + dx, z] as const;
      const data = pointData(array, at);
      const step = 0.005e-3;
      const across = picture(array, data, {
        frameLeft: at[0] - 2e-3,
        frameRight: at[0] + 2e-3,
        frameTop: at[1] - step / 2,
        frameBottom: at[1] + step / 2,
        pixel: step,
      }).image;
      const down = picture(array, data, {
        frameLeft: at[0] - step / 2,
        frameRight: at[0] + step / 2,
        frameTop: at[1] - 1.5e-3,
        frameBottom: at[1] + 1.5e-3,
        pixel: step,
      }).image;
      const [w, h] = [width(across, step), width(down, step)];
      expect(Math.abs(w / lateral - 1), `${count}: lateral ${w}`).toBeLessThan(0.02);
      expect(Math.abs(h / axial - 1), `${count}: axial ${h}`).toBeLessThan(0.02);
    }
  });
});

describe('first echo of a band', () => {
  it('gives back a pure delay at f0, and leaves out an echo 1 us later', async () => {
    const { firstEcho } = await import('../src/index.ts');
    const { bandOf } = await import('../src/signals/echo.ts');
    const pulse = { f0: 5e6, bandwidth: 0.6 };
    const band = bandOf(pulse, 64);
    const at = -0.9e-6;
    const delay = (t: number) =>
      Array.from(
        band.f,
        (f) => [Math.cos(2 * Math.PI * f * t), Math.sin(2 * Math.PI * f * t)] as [number, number],
      );
    const want = [Math.cos(2 * Math.PI * 5e6 * at), Math.sin(2 * Math.PI * 5e6 * at)];
    const one = firstEcho(delay(at), band, 5e6, at);
    expect(Math.hypot(one[0] - (want[0] as number), one[1] - (want[1] as number))).toBeLessThan(1e-9);
    // A second echo, as strong, 1 us later: a creeping wave round a hole.
    const late = delay(at + 1e-6);
    const two = firstEcho(
      delay(at).map(
        ([r, i], k) =>
          [r + ((late[k] as number[])[0] as number), i + ((late[k] as number[])[1] as number)] as [
            number,
            number,
          ],
      ),
      band,
      5e6,
      at,
    );
    expect(Math.hypot(two[0] - (want[0] as number), two[1] - (want[1] as number))).toBeLessThan(0.01);
  });
});

describe('TFM where an element has no time', () => {
  it('sums the other elements, and gives a number', () => {
    const { array, middle } = onBlock(16);
    const at = [middle, 20e-3] as const;
    const data = pointData(array, at);
    const g = pixelsOf({
      frameLeft: at[0] - 1e-3,
      frameRight: at[0] + 1e-3,
      frameTop: at[1] - 1e-3,
      frameBottom: at[1] + 1e-3,
      pixel: 0.1e-3,
    });
    const t = inSamples(timesOf(array.row, ['L'], g), data);
    const full = tfmRows(data, t, t, true, g);
    // Element 0 sees nothing anywhere.
    t.fill(NaN, 0, g.nodesX * g.nodesZ);
    const less = tfmRows(data, t, t, true, g);
    expect(less.every((v) => Number.isFinite(v))).toBe(true);
    const top = (v: Float32Array) => v.reduce((m, x) => Math.max(m, x), 0);
    // 15 of 16 elements: about (15/16)^2 of the peak.
    expect(top(less) / top(full)).toBeGreaterThan(0.8);
    expect(top(less) / top(full)).toBeLessThan(0.95);
  });
});

describe('time tables', () => {
  it('paint the same earliest times as the search over all rays, inside the metal', async () => {
    const { fromTemplate } = await import('@ultrasim/core');
    const { latticeOf } = await import('../src/index.ts');
    const p = fromTemplate('tfm', 'T');
    const array = arrayOf(p, 0);
    if (typeof array === 'string') throw new Error(array);
    const L = latticeOf(pixelsOf(p.groups[0] as Group));
    let [checked, missing, worst] = [0, 0, 0];
    for (const path of [['T'], ['T', 'T'], ['L']] as const)
      for (const e of [0, 40]) {
        const fast = array.row.earliest(e, path, L);
        for (let r = 0; r < L.nz; r += 3)
          for (let c = 0; c < L.nx; c += 3) {
            const [x, z] = [L.x0 + c * L.dx, L.z0 + r * L.dz];
            if (z <= 0) continue;
            const first = new Map<unknown, number>();
            for (const a of array.row.arrivals(e, path, [x, z]))
              first.set(a.strip, Math.min(first.get(a.strip) ?? Infinity, a.time));
            const old = first.size ? [...first.values()].reduce((s, t) => s + t, 0) / first.size : NaN;
            const now = fast[r * L.nx + c] as number;
            if (Number.isNaN(old) !== Number.isNaN(now)) missing++;
            else if (!Number.isNaN(old)) worst = Math.max(worst, Math.abs(now / old - 1));
            checked++;
          }
      }
    expect(checked).toBeGreaterThan(3000);
    expect(missing).toBe(0);
    // Kept as 32-bit numbers.
    expect(worst).toBeLessThan(2e-7);
  });
});

/** Straight L ways from the elements to a point, all of the same strength: the set-up of S21. */
function straightWays(array: ElementArray, at: readonly [number, number]) {
  const { row } = array;
  const c = row.e.scene.part.cL;
  const n = row.count;
  const w = {
    re: new Float64Array(n).fill(1),
    im: new Float64Array(n),
    dx: new Float64Array(n),
    dz: new Float64Array(n),
    px: new Float64Array(n),
    pz: new Float64Array(n),
    across: 1,
  };
  for (let e = 0; e < n; e++) {
    const own = row.e.strips.filter((s) => s.element === row.first + e);
    const x = own.reduce((m, s) => m + s.p[0] / own.length, 0);
    const l = Math.hypot(at[0] - x, at[1]);
    [w.dx[e], w.dz[e]] = [(at[0] - x) / l, at[1] / l];
    [w.px[e], w.pz[e]] = [(w.dx[e] as number) / c, (w.dz[e] as number) / c];
  }
  return w;
}

describe('maps of a TFM set-up', () => {
  it('S21 spot size by plane waves is the published size, within 2 %', () => {
    for (const [count, dx, z, lateral, axial] of [
      [32, 0, 30e-3, 1.694e-3, 0.885e-3],
      [64, 5e-3, 40e-3, 1.173e-3, 0.902e-3],
    ] as const) {
      const { array, middle } = onBlock(count);
      const w = straightWays(array, [middle + dx, z]);
      const size = spotSize(w, w, array.pulse);
      if (!size) throw new Error('no spot');
      expect(Math.abs(size.width / lateral - 1), `${count} ${size.width}`).toBeLessThan(0.02);
      expect(Math.abs(size.height / axial - 1), `${count} ${size.height}`).toBeLessThan(0.02);
    }
  });
  it('grid check gives the loss of moving the grid step by step, within 0.1 dB', () => {
    const { array, middle } = onBlock(64);
    const at = [middle + 5e-3, 40e-3] as const;
    const data = pointData(array, at);
    const w = straightWays(array, at);
    for (const pixel of [0.3e-3, 0.6e-3]) {
      const top = picture(array, data, {
        frameLeft: at[0] - 0.025e-3,
        frameRight: at[0] + 0.025e-3,
        frameTop: at[1] - 0.025e-3,
        frameBottom: at[1] + 0.025e-3,
        pixel: 0.05e-3,
      }).image[0] as number;
      let worst = Infinity;
      for (let u = 0; u < 8; u++)
        for (let v = 0; v < 8; v++) {
          const [sx, sz] = [(u * pixel) / 8, (v * pixel) / 8];
          const { image } = picture(array, data, {
            frameLeft: at[0] - sx - 1.5 * pixel,
            frameRight: at[0] - sx + 1.5 * pixel,
            frameTop: at[1] - sz - 1.5 * pixel,
            frameBottom: at[1] - sz + 1.5 * pixel,
            pixel,
          });
          worst = Math.min(worst, Math.max(...image));
        }
      const moved = -20 * Math.log10(worst / top);
      const loss = gridLoss(w, w, array.pulse, pixel);
      expect(Math.abs(loss - moved), `${pixel}: ${loss} against ${moved}`).toBeLessThan(0.1);
    }
  });
});

describe('sensitivity map', () => {
  it('ranks two places as the TFM pictures of the hole there do, within 1.5 dB', async () => {
    const { fromTemplate, newFlaw, sectionOf } = await import('@ultrasim/core');
    const base = fromTemplate('tfm', 'T');
    const group = { ...(base.groups[0] as Group), paths: 'T-T' as const };
    const p = { ...base, groups: [group] };
    const array = arrayOf(p, 0);
    if (typeof array === 'string') throw new Error(array);
    const section = sectionOf(p);
    const L = { x0: 0, dx: 1, nx: 1, z0: 0, dz: 1, nz: 1 };
    const diameter = p.signal.hole;
    const heard = [] as { map: number; image: number }[];
    for (const place of [
      [group.frameLeft + 12e-3, 8e-3],
      [group.frameLeft + 50e-3, 18e-3],
    ] as const) {
      const map = sensitivity(
        array.row,
        ['T'],
        ['T'],
        { ...L, x0: place[0], z0: place[1] },
        section,
        { kind: 'hole', diameter },
        array.ears,
        array.pulse,
        array.memo,
      )[0] as number;
      const hole = { ...newFlaw(p, 'hole', '1'), x: place[0], z: place[1], diameter };
      const one = { ...p, flaws: [hole] };
      const frame = {
        frameLeft: place[0] - 1.5e-3,
        frameRight: place[0] + 1.5e-3,
        frameTop: place[1] - 1.5e-3 - diameter / 2,
        frameBottom: place[1] + 1.5e-3 - diameter / 2,
        pixel: 0.1e-3,
      };
      const g = pixelsOf(frame);
      const raw = timesOf(array.row, ['T'], g);
      const t = raw.filter((v) => !Number.isNaN(v));
      const data = emptyElements(64, array.pulse.f0, 2 * Math.min(...t) - 3e-6, 2 * Math.max(...t) + 4e-6);
      addFlaws(data, arrayOf(one, 0) as ElementArray, one);
      const s = inSamples(raw, data);
      heard.push({ map, image: Math.max(...tfmRows(data, s, s, true, g)) });
    }
    const [a, b] = heard as [{ map: number; image: number }, { map: number; image: number }];
    const dB = (x: number) => 20 * Math.log10(x);
    expect(Math.abs(dB(a.map / b.map) - dB(a.image / b.image))).toBeLessThan(1.5);
    // The two places are not the same to the probe.
    expect(Math.abs(dB(a.image / b.image))).toBeGreaterThan(1);
  });
});
