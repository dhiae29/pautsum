/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays inside their own bounds */
/**
 * Small tests of phase 24: can each research topic be right in this app? What they showed, and the yes or no,
 * is in docs/research/PHASE24.md. Nothing in the app uses this file.
 */
import { describe, expect, it } from 'vitest';

type V3 = readonly [number, number, number];

describe('3D beam field: point sources over a flat face (Rayleigh)', () => {
  const c = 5920;
  const f = 5e6;
  const k = (2 * Math.PI * f) / c;
  const wave = c / f;
  /** Pressure over rho c v: (i k / 2 pi) times the sum of exp(-i k r) / r over the face, each source with its delay. */
  const field = (sources: { at: V3; area: number; delay?: number }[], [x, y, z]: V3) => {
    let re = 0;
    let im = 0;
    for (const { at, area, delay = 0 } of sources) {
      const r = Math.hypot(x - at[0], y - at[1], z - at[2]);
      const phase = -k * (r + c * delay);
      re += (area * Math.cos(phase)) / r;
      im += (area * Math.sin(phase)) / r;
    }
    return (k / (2 * Math.PI)) * Math.hypot(re, im);
  };

  it('agrees with the closed form on the axis of a round probe', () => {
    // O'Neil, Theory of focusing radiators, 1949, https://doi.org/10.1121/1.1906542, flat case:
    // |p| = 2 |sin(k (sqrt(z^2 + a^2) - z) / 2)|.
    const a = 5e-3;
    const rings = 60;
    const disc = Array.from({ length: rings }, (_, i) => {
      const r = ((i + 0.5) * a) / rings;
      const n = Math.ceil((2 * Math.PI * r) / (a / rings));
      return Array.from({ length: n }, (_, j) => ({
        at: [r * Math.cos((2 * Math.PI * j) / n), r * Math.sin((2 * Math.PI * j) / n), 0] as V3,
        area: (2 * Math.PI * r * (a / rings)) / n,
      }));
    }).flat();
    for (const z of [8e-3, 12e-3, 21e-3, 40e-3, 80e-3]) {
      const exact = 2 * Math.abs(Math.sin((k * (Math.hypot(z, a) - z)) / 2));
      expect(field(disc, [0, 0, z])).toBeCloseTo(exact, 2);
    }
  });

  it('a matrix probe sends its beam out of the plane at the angles asked for', () => {
    const pitch = 0.5 * wave;
    const to = { angle: (30 * Math.PI) / 180, skew: (20 * Math.PI) / 180 };
    const way = (angle: number, skew: number): V3 => [
      Math.sin(angle) * Math.cos(skew),
      Math.sin(angle) * Math.sin(skew),
      Math.cos(angle),
    ];
    const u = way(to.angle, to.skew);
    const matrix = Array.from({ length: 256 }, (_, i) => {
      const at: V3 = [((i % 16) - 7.5) * pitch, (Math.floor(i / 16) - 7.5) * pitch, 0];
      return { at, area: pitch ** 2, delay: (at[0] * u[0] + at[1] * u[1]) / c };
    });
    let best = { p: 0, angle: 0, skew: 0 };
    for (let angle = 20; angle <= 40; angle++)
      for (let skew = 5; skew <= 35; skew++) {
        const p = field(
          matrix,
          way((angle * Math.PI) / 180, (skew * Math.PI) / 180).map((v) => v * 0.5) as unknown as V3,
        );
        if (p > best.p) best = { p, angle, skew };
      }
    expect(Math.abs(best.angle - 30)).toBeLessThanOrEqual(1);
    expect(Math.abs(best.skew - 20)).toBeLessThanOrEqual(1);
  });
});

describe('coarse-grain weld: speed and bending in one even grain direction', () => {
  // Constants of type 308 steel: Connolly, thesis, Imperial College London, table 2.3.
  const [c11, c13, c44, rho] = [216e9, 145e9, 129e9, 7900];
  /** Christoffel's equation in the plane of two cube axes; the larger root is the longitudinal wave. */
  const speed = (angle: number, wave: 'L' | 'T') => {
    const [s, n] = [Math.sin(angle), Math.cos(angle)];
    const a = c11 * s * s + c44 * n * n;
    const b = c44 * s * s + c11 * n * n;
    const d = (c13 + c44) * s * n;
    const root = Math.hypot((a - b) / 2, d);
    return Math.sqrt(((a + b) / 2 + (wave === 'L' ? root : -root)) / rho);
  };
  /** Angle between the way of the energy and the way of the wave front: tan = v'/v. */
  const bend = (angle: number, wave: 'L' | 'T') =>
    (Math.atan((speed(angle + 1e-5, wave) - speed(angle - 1e-5, wave)) / 2e-5 / speed(angle, wave)) * 180) /
    Math.PI;
  const angles = Array.from({ length: 91 }, (_, i) => (i * Math.PI) / 180);

  it('gives the closed forms along the axis and at 45 degrees', () => {
    expect(speed(0, 'L')).toBeCloseTo(Math.sqrt(c11 / rho), 6);
    expect(speed(0, 'T')).toBeCloseTo(Math.sqrt(c44 / rho), 6);
    expect(speed(Math.PI / 4, 'L')).toBeCloseTo(Math.sqrt((c11 + c13 + 2 * c44) / 2 / rho), 6);
    expect(speed(Math.PI / 4, 'T')).toBeCloseTo(Math.sqrt((c11 - c13) / 2 / rho), 6);
  });

  it('shear beams bend far more than longitudinal ones', () => {
    // Our own numbers, from the closed equation above; no published value was found to set beside them.
    const most = (wave: 'L' | 'T') => Math.max(...angles.map((a) => Math.abs(bend(a, wave))));
    expect({ L: Math.round(most('L')), T: Math.round(most('T')) }).toEqual({ L: 21, T: 50 });
  });
});

it('3D full wave: a small elastic grid carries a pressure pulse at cL and as 1/r', () => {
  // Staggered grid of Virieux 1986, https://doi.org/10.1190/1.1442147, in three directions, second order.
  // Outside an explosion the mean stress keeps the wave equation, so it falls exactly as 1/r.
  const [cL, cT, rho, h, n] = [5920, 3240, 7850, 1e-4, 72];
  const mu = rho * cT ** 2;
  const lam = rho * cL ** 2 - 2 * mu;
  const dt = (0.5 * h) / cL;
  const f = cL / (10 * h);
  const [X, Y, Z] = [1, n, n * n];
  const made = () => new Float32Array(n ** 3);
  const [vx, vy, vz, xx, yy, zz, xy, xz, yz] = [
    made(),
    made(),
    made(),
    made(),
    made(),
    made(),
    made(),
    made(),
    made(),
  ];
  const mid = (n / 2) * (X + Y + Z);
  const near: number[] = [];
  const far: number[] = [];
  const [a, b] = [dt / (rho * h), dt / h];
  for (let step = 0; step < 100; step++) {
    for (let k = 1; k < n - 1; k++)
      for (let j = 1; j < n - 1; j++)
        for (let i = k * Z + j * Y + 1, end = i + n - 2; i < end; i++) {
          vx[i]! += a * (xx[i + X]! - xx[i]! + xy[i]! - xy[i - Y]! + xz[i]! - xz[i - Z]!);
          vy[i]! += a * (yy[i + Y]! - yy[i]! + xy[i]! - xy[i - X]! + yz[i]! - yz[i - Z]!);
          vz[i]! += a * (zz[i + Z]! - zz[i]! + xz[i]! - xz[i - X]! + yz[i]! - yz[i - Y]!);
        }
    for (let k = 1; k < n - 1; k++)
      for (let j = 1; j < n - 1; j++)
        for (let i = k * Z + j * Y + 1, end = i + n - 2; i < end; i++) {
          const ex = vx[i]! - vx[i - X]!;
          const ey = vy[i]! - vy[i - Y]!;
          const ez = vz[i]! - vz[i - Z]!;
          const all = lam * (ex + ey + ez);
          xx[i]! += b * (all + 2 * mu * ex);
          yy[i]! += b * (all + 2 * mu * ey);
          zz[i]! += b * (all + 2 * mu * ez);
          xy[i]! += b * mu * (vx[i + Y]! - vx[i]! + vy[i + X]! - vy[i]!);
          xz[i]! += b * mu * (vx[i + Z]! - vx[i]! + vz[i + X]! - vz[i]!);
          yz[i]! += b * mu * (vy[i + Z]! - vy[i]! + vz[i + Y]! - vz[i]!);
        }
    const t = step * dt - 1.2 / f;
    const push = (1 - 2 * (Math.PI * f * t) ** 2) * Math.exp(-((Math.PI * f * t) ** 2));
    for (const s of [xx, yy, zz]) s[mid]! += push;
    const mean = (at: number) => xx[at]! + yy[at]! + zz[at]!;
    near.push(mean(mid + 10 * X));
    far.push(mean(mid + 20 * X));
  }
  const top = (s: number[]) => {
    const i = s.reduce((m, v, j) => (Math.abs(v) > Math.abs(s[m]!) ? j : m), 0);
    const [l, c, r] = [s[i - 1]!, s[i]!, s[i + 1]!];
    const shift = (l - r) / (2 * (l - 2 * c + r));
    return { time: (i + shift) * dt, height: Math.abs(c - ((l - r) * shift) / 4) };
  };
  expect((top(far).time - top(near).time) / ((10 * h) / cL)).toBeCloseTo(1, 1);
  expect(top(near).height / top(far).height / 2).toBeCloseTo(1, 1);
}, 60_000);

describe('STL: a section through a mesh', () => {
  /** Binary STL: 80 bytes of head, the count, then 50 bytes for each triangle. */
  const read = (data: DataView) =>
    Array.from({ length: data.getUint32(80, true) }, (_, t) =>
      [0, 1, 2].map(
        (p) => [0, 1, 2].map((q) => data.getFloat32(96 + t * 50 + p * 12 + q * 4, true)) as unknown as V3,
      ),
    );
  /** Pieces of the outline in the plane y = 0, and twice the area inside from their cross products. */
  const section = (mesh: V3[][]) =>
    mesh.flatMap((t) => {
      const cut = t.flatMap((p, i) => {
        const q = t[(i + 1) % 3]!;
        if (p[1] < 0 === q[1] < 0) return [];
        const s = p[1] / (p[1] - q[1]);
        return [{ at: [p[0] + s * (q[0] - p[0]), p[2] + s * (q[2] - p[2])] as const, up: p[1] < 0 }];
      });
      if (cut.length < 2) return [];
      return [cut[0]!.up ? [cut[0]!.at, cut[1]!.at] : [cut[1]!.at, cut[0]!.at]];
    });

  it('finds the outline of a bar with 64 sides, closed and with its area', () => {
    const [n, r] = [64, 10];
    const rim = (i: number, y: number): V3 => {
      const a = (2 * Math.PI * i) / n;
      return [r * Math.cos(a), y, r * Math.sin(a)];
    };
    const mesh = Array.from({ length: n }, (_, i) => [
      [rim(i, -5), rim(i, 7), rim(i + 1, -5)],
      [rim(i + 1, -5), rim(i, 7), rim(i + 1, 7)],
    ]).flat();
    const data = new DataView(new ArrayBuffer(84 + 50 * mesh.length));
    data.setUint32(80, mesh.length, true);
    mesh.forEach((t, i) =>
      t.forEach((p, j) => p.forEach((v, q) => data.setFloat32(96 + i * 50 + j * 12 + q * 4, v, true))),
    );
    const pieces = section(read(data));
    const name = (p: readonly [number, number]) => p.map((v) => (Math.round(v * 1e4) + 0).toString()).join();
    expect(pieces.map((p) => name(p[0]!)).sort()).toEqual(pieces.map((p) => name(p[1]!)).sort());
    const area = pieces.reduce((s, [p, q]) => s + (p![0] * q![1] - q![0] * p![1]) / 2, 0);
    expect(Math.abs(area)).toBeCloseTo((n / 2) * r ** 2 * Math.sin((2 * Math.PI) / n), 3);
  });
});

it('POD: a fit of found and missed gives published numbers', () => {
  // The same logistic fit as for hit and miss. Data: Dalal, Fowlkes, Hoadley 1989,
  // https://doi.org/10.1080/01621459.1989.10478858 (23 flights, temperature, O-ring trouble or not).
  // Numbers: https://byuistats.github.io/Statistics-Notebook/Analyses/Logistic%20Regression/Examples/challengerLogisticReg.html
  const yes = [53, 57, 58, 63, 70, 70, 75];
  const no = [66, 67, 67, 67, 68, 69, 70, 70, 72, 73, 75, 76, 76, 78, 79, 81];
  const rows = [...yes.map((x) => [x, 1] as const), ...no.map((x) => [x, 0] as const)];
  let [b0, b1] = [0, 0];
  let [i00, i01, i11] = [0, 0, 0];
  const chance = (x: number) => 1 / (1 + Math.exp(-b0 - b1 * x));
  for (let round = 0; round < 25; round++) {
    let [g0, g1] = [0, 0];
    [i00, i01, i11] = [0, 0, 0];
    for (const [x, y] of rows) {
      const p = chance(x);
      g0 += y - p;
      g1 += (y - p) * x;
      i00 += p * (1 - p);
      i01 += p * (1 - p) * x;
      i11 += p * (1 - p) * x * x;
    }
    const det = i00 * i11 - i01 ** 2;
    b0 += (i11 * g0 - i01 * g1) / det;
    b1 += (i00 * g1 - i01 * g0) / det;
  }
  const det = i00 * i11 - i01 ** 2;
  expect(b0).toBeCloseTo(15.04, 2);
  expect(b1).toBeCloseTo(-0.2322, 4);
  expect(Math.sqrt(i11 / det)).toBeCloseTo(7.379, 2);
  expect(Math.sqrt(i00 / det)).toBeCloseTo(0.1082, 3);
  expect(-2 * rows.reduce((s, [x, y]) => s + Math.log(y ? chance(x) : 1 - chance(x)), 0)).toBeCloseTo(
    20.32,
    2,
  );
});

it('HTHA: open round microcracks raise the ratio of shear to longitudinal speed as published', () => {
  // Few cracks, all ways round, no pull between them: Budiansky and O'Connell 1976,
  // https://doi.org/10.1016/0020-7683(76)90044-5, first order in the crack density e = N a^3.
  // Published ratios: 0.55 sound, 0.59 far gone, https://pmc.ncbi.nlm.nih.gov/articles/PMC9267232.
  const ratio = (e: number, nu = 0.29) => {
    const K = (1 + nu) / (3 * (1 - 2 * nu)) / (1 + ((16 / 9) * (1 - nu ** 2) * e) / (1 - 2 * nu));
    const G = 0.5 / (1 + ((32 / 45) * (1 - nu) * (5 - nu) * e) / (2 - nu));
    return Math.sqrt(G / (K + (4 / 3) * G));
  };
  const at = (want: number) => {
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 50; i++) {
      const m = (lo + hi) / 2;
      if (ratio(m) < want) lo = m;
      else hi = m;
    }
    return lo;
  };
  expect(ratio(0)).toBeCloseTo(0.544, 3);
  expect([at(0.55), at(0.59)].map((e) => +e.toFixed(3))).toEqual([0.016, 0.163]);
});

describe('guided waves: the Rayleigh-Lamb equations for a plate', () => {
  // Rayleigh 1888, Lamb 1917. Steel Q235 from https://pmc.ncbi.nlm.nih.gov/articles/PMC6600749, table 1.
  const [cL, cT] = [5856, 3130];
  /** Slowest wave of a family at frequency times thickness (Hz m), thickness 1 m. */
  const slowest = (family: 'S' | 'A', fd: number) => {
    const w = 2 * Math.PI * fd;
    const value = (c: number) => {
      const k = w / c;
      const p2 = (w / cL) ** 2 - k * k;
      const q2 = (w / cT) ** 2 - k * k;
      const [p, q] = [Math.sqrt(Math.abs(p2)), Math.sqrt(Math.abs(q2))];
      const cos = (v2: number, v: number) => (v2 < 0 ? Math.cosh(v / 2) : Math.cos(v / 2));
      const sinc = (v2: number, v: number) => (v2 < 0 ? Math.sinh(v / 2) : Math.sin(v / 2)) / v;
      return family === 'S'
        ? (q2 - k * k) ** 2 * cos(p2, p) * sinc(q2, q) + 4 * k * k * p2 * sinc(p2, p) * cos(q2, q)
        : (q2 - k * k) ** 2 * sinc(p2, p) * cos(q2, q) + 4 * k * k * q2 * sinc(q2, q) * cos(p2, p);
    };
    const step = 1.0137;
    for (let c = 50; c < 2 * cL; c += step) {
      if (value(c) > 0 === value(c + step) > 0) continue;
      let [lo, hi] = [c, c + step];
      for (let i = 0; i < 50; i++) {
        const m = (lo + hi) / 2;
        if (value(lo) > 0 === value(m) > 0) lo = m;
        else hi = m;
      }
      return lo;
    }
    return NaN;
  };

  it('meets the thin plate, the exact Lame wave and the Rayleigh wave', () => {
    const plate = 2 * cT * Math.sqrt(1 - (cT / cL) ** 2);
    expect(slowest('S', 50) / plate).toBeCloseTo(1, 4);
    // Bending of a thin plate: c^4 = w^2 E d^2 / (12 rho (1 - nu^2)), and E / (rho (1 - nu^2)) is the plate speed squared.
    expect(slowest('A', 10) / Math.sqrt((2 * Math.PI * 10 * plate) / Math.sqrt(12))).toBeCloseTo(1, 2);
    expect(slowest('S', cT / Math.SQRT2)).toBeCloseTo(Math.SQRT2 * cT, 3);
    let [lo, hi] = [0.8 * cT, 0.99 * cT];
    for (let i = 0; i < 50; i++) {
      const c = (lo + hi) / 2;
      const x = (c / cT) ** 2;
      if ((2 - x) ** 2 < 4 * Math.sqrt((1 - x) * (1 - x * (cT / cL) ** 2))) lo = c;
      else hi = c;
    }
    expect(slowest('A', 20e3) / lo).toBeCloseTo(1, 3);
    expect(slowest('S', 20e3) / lo).toBeCloseTo(1, 3);
  });
});
