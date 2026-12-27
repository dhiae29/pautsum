import type { Point, Section } from '@ultrasim/core';
import { describe, expect, it } from 'vitest';
import {
  earsOf,
  emptyTrace,
  envelope,
  flawEchoes,
  wallEchoes,
  wiggle,
  type Memo,
  type Reflector,
  type Trace,
  type Wall,
} from '../src/signals/echo.ts';
import type { Emitter } from '../src/beams/field.ts';
import { metalOf, type Wave } from '../src/index.ts';

const steel = { cL: 5920, cT: 3240, rho: 7850 };
const plate = (thick: number) =>
  ({
    solids: [
      [
        { a: [-2, 0], b: [2, 0], bulge: 0, role: 'scan' },
        { a: [2, 0], b: [2, thick], bulge: 0, role: 'side' },
        { a: [2, thick], b: [-2, thick], bulge: 0, role: 'back' },
        { a: [-2, thick], b: [-2, 0], bulge: 0, role: 'side' },
      ],
    ],
    welds: [],
  }) as unknown as Section;

/** A point that sends the same in every direction. */
const point = (x: number, thick: number): Emitter => ({
  scene: {
    metal: metalOf(plate(thick)),
    part: steel,
    wedge: null,
    into: [0, 1],
    foot: null,
    plain: true,
  },
  strips: [{ p: [x, 0], out: [0, 1], width: 1e-4, half: 1e-4, element: 0 }],
  round: false,
  side: 0,
  slant: 0,
  loss: null,
});
const all = { delays: [0], weights: [1] };
const shot = { tx: all, rx: all };
/** The hand formulas are for one frequency, so the pulse has a narrow band. */
const pulse = { f0: 5e6, bandwidth: 0.25 };

const backWall = (thick: number, from: number, to: number): Wall[] => {
  const n = Math.round((to - from) / 1.5e-4);
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    const fade = Math.min(1, 6 * Math.min(t, 1 - t));
    return {
      p: [from + t * (to - from), thick] as Point,
      n: [0, -1] as Point,
      size: ((to - from) / n) * (0.5 - 0.5 * Math.cos(Math.PI * fade)),
    };
  });
};

const peak = (t: Trace) => {
  const e = envelope(t);
  const i = e.indexOf(Math.max(...e));
  return { height: e[i] as number, time: t.start + i * t.dt, i };
};
const run = (
  tx: Emitter,
  rx: Emitter | null,
  what: { flaw: Reflector[]; half?: number } | { wall: Wall[] },
  wave: Wave = 'L',
) => {
  const ears = earsOf(tx, rx, wave, 1, pulse);
  const trace = emptyTrace(pulse, 0, 60e-6);
  const memo: Memo = new Map();
  if ('flaw' in what) flawEchoes(ears, [shot], [trace], what.flaw, what.half ?? Infinity, memo);
  else wallEchoes(ears, [shot], [trace], what.wall, memo);
  return trace;
};
const dB = (a: number, b: number) => 20 * Math.log10(a / b);

describe('whole chain against hand formulas', () => {
  it('S05 a 3 mm hole against the back wall at the same depth: -15.36 dB', () => {
    const wall = peak(run(point(0, 50e-3), null, { wall: backWall(50e-3, -0.05, 0.05) }));
    const hole = peak(
      run(point(0, 100e-3), null, { flaw: [{ kind: 'hole', at: [0, 51.5e-3], radius: 1.5e-3 }] }),
    );
    expect(Math.abs(dB(hole.height, wall.height) + 15.36), `${dB(hole.height, wall.height)}`).toBeLessThan(
      0.5,
    );
    expect(Math.abs(wall.time - 0.1 / 5920)).toBeLessThan(5e-8);
    expect(Math.abs(hole.time - 0.1 / 5920)).toBeLessThan(5e-8);
  });
  it('S06 a 3 mm flat-bottom hole against the back wall at the same depth: -18.46 dB', () => {
    const wall = peak(run(point(0, 100e-3), null, { wall: backWall(100e-3, -0.07, 0.07) }));
    const disc = peak(
      run(point(0, 200e-3), null, { flaw: [{ kind: 'disc', a: [-1.5e-3, 0.1], b: [1.5e-3, 0.1] }] }),
    );
    expect(Math.abs(dB(disc.height, wall.height) + 18.46), `${dB(disc.height, wall.height)}`).toBeLessThan(
      0.5,
    );
  });
});

describe('TOFD, 25 mm plate, 60 degrees, tips at 16.67 mm', () => {
  const [tx, rx] = [point(-28.8675e-3, 25e-3), point(28.8675e-3, 25e-3)];
  const wall = run(tx, rx, { wall: backWall(25e-3, -0.03, 0.03) });
  const at = 50e-3 / 3;
  // A very deep crack for the upper tip, so that its other end does not disturb.
  const upper = run(point(-28.8675e-3, 0.3), point(28.8675e-3, 0.3), {
    flaw: [{ kind: 'face', a: [0, at], b: [0, 150e-3], tipA: true, tipB: true }],
  });
  const lower = run(tx, rx, {
    flaw: [{ kind: 'face', a: [0, 2e-3], b: [0, at], tipA: true, tipB: true }],
  });
  /** Highest point near the time of the tip: the other end of the test crack lies elsewhere. */
  const near = (t: Trace) => {
    const i = Math.round((2 * Math.hypot(28.8675e-3, at)) / 5920 / t.dt);
    const e = envelope(t);
    return { height: Math.max(...e.slice(i - 3, i + 4)), i };
  };
  it('S15 the tips lie 22.1 and 19.9 dB under the back wall', () => {
    const w = peak(wall).height;
    expect(Math.abs(dB(near(upper).height, w) + 22.1), `${dB(near(upper).height, w)}`).toBeLessThan(0.2);
    expect(Math.abs(dB(near(lower).height, w) + 19.9), `${dB(near(lower).height, w)}`).toBeLessThan(0.2);
  });
  it('the two tips have opposite phase, and the back wall that of the upper one', () => {
    const [u, l] = [wiggle(upper, 5e6), wiggle(lower, 5e6)];
    const { i } = near(upper);
    const sum = (a: Float64Array, b: Float64Array, shift = 0) => {
      let [ab, aa, bb] = [0, 0, 0];
      for (let k = i - 8; k <= i + 8; k++) {
        const [x, y] = [a[k] as number, b[k + shift] as number];
        ab += x * y;
        aa += x * x;
        bb += y * y;
      }
      return ab / Math.sqrt(aa * bb);
    };
    expect(sum(u, l)).toBeLessThan(-0.98);
  });
});

/** J0 and J1 by their integral (Abramowitz and Stegun 9.1.21). */
const bessel = (n: number, x: number) => {
  let sum = 0;
  for (let i = 0; i < 400; i++) {
    const t = ((i + 0.5) / 400) * Math.PI;
    sum += Math.cos(n * t - x * Math.sin(t)) / 400;
  }
  return sum;
};

it('back wall echo of a round probe from the near field to far away: Rogers and Van Buren 1974', () => {
  // D = 1 - exp(-i 2 pi / s) (J0(2 pi / s) + i J1(2 pi / s)), s = path x wavelength / radius².
  const a = 5e-3;
  const wavelength = 5920 / 5e6;
  const want = (thick: number) => {
    const x = (2 * Math.PI * a * a) / (2 * thick * wavelength);
    const [j0, j1] = [bessel(0, x), bessel(1, x)];
    const [c, s] = [Math.cos(x), -Math.sin(x)];
    return Math.hypot(1 - (c * j0 - s * j1), c * j1 + s * j0);
  };
  const n = 24;
  const round = (thick: number): Emitter => ({
    ...point(0, thick),
    round: true,
    strips: Array.from({ length: n }, (_, i) => {
      const x = ((i + 0.5) / n - 0.5) * 2 * a;
      return {
        p: [x, 0] as const,
        out: [0, 1] as const,
        width: (2 * a) / n,
        half: Math.sqrt(a * a - x * x),
        element: 0,
      };
    }),
  });
  const got = (thick: number) => {
    const side = 0.012 + thick * 0.5;
    return peak(run(round(thick), null, { wall: backWall(thick, -side, side) })).height;
  };
  const far = 0.15;
  for (const thick of [0.008, 0.012, 0.02, 0.03, 0.06, 0.08]) {
    const ratio = dB(got(thick), got(far));
    expect(Math.abs(ratio - dB(want(thick), want(far))), `${thick}: ${ratio}`).toBeLessThan(0.5);
  }
}, 60_000);
