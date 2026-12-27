import { fastWave, FIELDS, type FastWave, type Field } from './waveFast.ts';

/**
 * Full-wave model, level 4: 2D elastic waves (P and SV, plane strain) on a staggered grid, second order
 * (Virieux 1986; PHYSICS.md 10). Fourth order (Levander 1988) where the cell and all cells up to two away hold the
 * same medium; second order next to faces, holes, cracks and other media. One cell is h wide. Inside, units are:
 * length h, speed the fastest cL of the media, density the highest density. So the time step is 0.5 (stable below
 * 0.6061 with fourth order, PHYSICS.md 10).
 *
 * Places in a cell (i, j), z down: vx at (i, j); sxx and szz at (i + 1/2, j); sxz at (i, j + 1/2);
 * vz at (i + 1/2, j + 1/2). The medium of a cell is the one at its sxx place. Empty cells have nothing:
 * where they meet metal the wave sees a free surface. Coefficients between cells are averaged: density by the
 * mean, shear stiffness by the harmonic mean of the four cells round (Moczo et al. 2002). So sxz is 0 on every
 * edge of a hole, a crack or the part, and also where metal meets water.
 *
 * Absorbing edges: CPML (Komatitsch and Martin 2007) with kappa 1, a square profile and R = 1e-4.
 */
export interface WaveMedium {
  rho: number;
  cL: number;
  /** 0 for a liquid. */
  cT: number;
}

export interface WaveGrid {
  nx: number;
  nz: number;
  /** Medium of every cell: 0 empty, k is media[k - 1]. Row after row. */
  cells: Uint8Array;
  media: readonly WaveMedium[];
  /** Cells of absorbing edge on each side. 0: none (the edge is then a hard wall). */
  edge: number;
  /** Centre frequency times h over the fastest speed: sets how the edge treats low frequencies. */
  f0: number;
  /** The grid repeats from left to right (tests of plane waves). */
  round?: boolean;
}

/** Time step in units of h over the fastest speed. */
export const WAVE_DT = 0.5;
/** Fourth-order weights: h f' = C1 [f(+1/2) - f(-1/2)] + C2 [f(+3/2) - f(-3/2)] (PHYSICS.md 10). */
const C1 = 9 / 8;
const C2 = -1 / 24;
/** The R of the absorbing edge at straight incidence. */
const R = 1e-4;

export class Wave2D {
  readonly dt = WAVE_DT;
  readonly nx: number;
  readonly nz: number;
  readonly vx: Float32Array;
  readonly vz: Float32Array;
  readonly sxx: Float32Array;
  readonly szz: Float32Array;
  readonly sxz: Float32Array;
  /** 1 / density at vx and vz; lambda + 2 mu and lambda for sxx, and for szz; mu at sxz. */
  readonly bx: Float32Array;
  readonly bz: Float32Array;
  readonly m: Float32Array;
  readonly l: Float32Array;
  readonly mz: Float32Array;
  readonly lz: Float32Array;
  readonly mu: Float32Array;
  /** Memory of the absorbing edge, one per derivative. */
  private readonly psi: Float32Array[];
  /** Edge coefficients along x at whole and half places, and along z. a: 0 outside the edge. */
  readonly edges: { a: Float32Array; b: Float32Array }[];
  private readonly round: boolean;
  /** Cells of absorbing edge on each side. */
  readonly edge: number;
  /** 1 where the fourth-order step is used. */
  readonly four: Uint8Array;
  /** Steps to the columns 2 and 1 to the left and 1 and 2 to the right; they wrap round. */
  private readonly cols: [Int32Array, Int32Array, Int32Array, Int32Array];
  private readonly fast: FastWave | null;
  /** Runs of cells, first and one past the last: those with one metal all round, for the fast loops. */
  private readonly runs: Int32Array;
  /** The other cells that are not empty; each run lies in one row. */
  private readonly rest: Int32Array;
  steps = 0;

  /** plain: without the fast loops, as in a browser that lacks them. */
  constructor(grid: WaveGrid, plain = false) {
    const { nx, nz, cells, media, edge } = grid;
    [this.nx, this.nz, this.edge, this.round] = [nx, nz, edge, !!grid.round];
    const n = nx * nz;
    // The columns at both sides of a grid that repeats are neighbours, which the fast loops do not know.
    this.fast = plain || grid.round ? null : fastWave(nx, nz, WAVE_DT, C1, C2);
    const own =
      this.fast?.fields ??
      (Object.fromEntries(FIELDS.map((f) => [f, new Float32Array(n)])) as Record<Field, Float32Array>);
    ({ vx: this.vx, vz: this.vz, sxx: this.sxx, szz: this.szz, sxz: this.sxz } = own);
    ({ bx: this.bx, bz: this.bz, m: this.m, l: this.l, mz: this.mz, lz: this.lz, mu: this.mu } = own);
    this.psi = [own.p0, own.p1, own.p2, own.p3, own.p4, own.p5, own.p6, own.p7];
    const c = Math.max(...media.map((d) => d.cL));
    const r = Math.max(...media.map((d) => d.rho));
    const rho = media.map((d) => d.rho / r);
    const mu = media.map((d) => (d.rho * d.cT * d.cT) / (r * c * c));
    const big = media.map((d) => (d.rho * d.cL * d.cL) / (r * c * c));
    const at = (i: number, j: number) => {
      if (this.round) i = (i + nx) % nx;
      return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : (cells[j * nx + i] as number);
    };
    const of = (list: number[], k: number) => (k ? (list[k - 1] as number) : 0);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const own = at(i, j);
        this.m[k] = of(big, own);
        this.l[k] = of(big, own) - 2 * of(mu, own);
        const mean = (a: number, b: number) => (of(rho, a) + of(rho, b)) / 2;
        const x = mean(at(i - 1, j), own);
        const z = mean(own, at(i, j + 1));
        this.bx[k] = x ? 1 / x : 0;
        this.bz[k] = z ? 1 / z : 0;
        const round = [at(i - 1, j), own, at(i - 1, j + 1), at(i, j + 1)].map((q) => of(mu, q));
        this.mu[k] = round.some((v) => v === 0) ? 0 : 4 / round.reduce((s, v) => s + 1 / v, 0);
        [this.mz[k], this.lz[k]] = [this.m[k] as number, this.l[k] as number];
      }
    // A flat face, empty above or below: the face lies on the row of this cell, which holds half the metal.
    // szz stays 0 there, sxx keeps 4 mu (lambda + mu) / (lambda + 2 mu), halved; 1 / density doubles; vz beyond
    // the face stays 0 (image method, PHYSICS.md 10; the test solver of W02 and W07).
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const own = at(i, j);
        const [up, down] = [!at(i, j - 1), !at(i, j + 1)];
        if (!own || !(up || down) || !this.m[k]) continue;
        const [big, lam] = [this.m[k] as number, this.l[k] as number];
        this.m[k] = (big - (lam * lam) / big) / 2;
        [this.l[k], this.mz[k], this.lz[k]] = [0, 0, 0];
        this.bx[k] = 2 * (this.bx[k] as number);
        if (up && j > 0) this.bz[k - nx] = 0;
        if (down) this.bz[k] = 0;
      }
    this.four = new Uint8Array(n);
    for (let j = 2; j < nz - 2; j++)
      for (let i = this.round ? 0 : 2; i < (this.round ? nx : nx - 2); i++) {
        const own = at(i, j);
        let same = own > 0;
        for (let q = -2; q <= 2 && same; q++)
          for (let p = -2; p <= 2 && same; p++) same = at(i + p, j + q) === own;
        this.four[j * nx + i] = same ? 1 : 0;
      }
    own.near.set(Float32Array.from(this.four, (v) => (v ? C1 : 1)));
    own.far.set(Float32Array.from(this.four, (v) => (v ? C2 : 0)));
    [this.runs, this.rest] = this.sort();
    this.cols = [-2, -1, 1, 2].map((s) =>
      Int32Array.from({ length: nx }, (_, i) => ((i + s + 2 * nx) % nx) - i),
    ) as [Int32Array, Int32Array, Int32Array, Int32Array];
    // CPML: d = d0 (u / L)^2, alpha = pi f0 (1 - u / L), b = exp(-(d + alpha) dt), a = d (b - 1) / (d + alpha).
    const profile = (count: number, half: number) => {
      const a = new Float32Array(count);
      const b = new Float32Array(count);
      if (!edge) return { a, b };
      const d0 = (-3 * Math.log(R)) / (2 * edge);
      for (let i = 0; i < count; i++) {
        const p = i + half;
        const u = Math.max(edge - p, p - (count - 1 - edge), 0) / edge;
        if (u <= 0) continue;
        const d = d0 * u * u;
        const alpha = Math.PI * grid.f0 * (1 - u);
        b[i] = Math.exp(-(d + alpha) * WAVE_DT);
        a[i] = (d * ((b[i] as number) - 1)) / (d + alpha);
      }
      return { a, b };
    };
    this.edges = [profile(nx, 0), profile(nx, 0.5), profile(nz, 0), profile(nz, 0.5)];
    if (this.round)
      for (const e of this.edges.slice(0, 2)) [e.a, e.b] = [new Float32Array(nx), new Float32Array(nx)];
    const [w, half] = this.edges as [Edge, Edge];
    this.fast?.across.wa.set(w.a);
    this.fast?.across.wb.set(w.b);
    this.fast?.across.ha.set(half.a);
    this.fast?.across.hb.set(half.b);
  }

  /** Which cells go which way. A cell with no metal at any of its places stays 0 for ever and is left out. */
  private sort(): [Int32Array, Int32Array] {
    const { nx, nz, edge, four, bx, bz, m, mz, mu } = this;
    const [runs, rest]: [number[], number[]] = [[], []];
    const side = Math.max(edge, 2);
    const [from, to] = this.round ? [0, nx] : [1, nx - 1];
    for (let j = 1; j < nz - 1; j++) {
      const row = j * nx;
      const inside = this.fast && j >= side && j < nz - 1 - side;
      let open = false;
      for (let k = row + from; k < row + to; k++) {
        let end = k;
        if (inside && k >= row + side)
          while (
            end < row + nx - 1 - side &&
            four[end] &&
            m[end] === m[k] &&
            bx[end] === bx[k] &&
            mu[end] === mu[k]
          )
            end++;
        end -= (end - k) % 4;
        if (end > k) {
          runs.push(k, end);
          k = end - 1;
          open = false;
        } else if (bx[k] || bz[k] || m[k] || mz[k] || mu[k]) {
          if (open) rest[rest.length - 1] = k + 1;
          else rest.push(k, k + 1);
          open = true;
        } else open = false;
      }
    }
    return [Int32Array.from(runs), Int32Array.from(rest)];
  }

  step() {
    if (this.fast) this.stepFast(this.fast);
    else this.stepPlain();
    this.steps++;
  }

  private stepFast(fast: FastWave) {
    const { nx, dt, runs, rest, bx, bz, m, l, mu } = this;
    const g = (a: F | Int32Array, k: number) => a[k] as number;
    const [, , zw, zh] = this.edges as [Edge, Edge, Edge, Edge];
    const others = (loop: FastWave['anySpeeds']) => {
      for (let r = 0; r < rest.length; r += 2) {
        const k = g(rest, r);
        const j = Math.floor(k / nx);
        loop(k, g(rest, r + 1), k - j * nx, g(zw.b, j), g(zw.a, j), g(zh.b, j), g(zh.a, j));
      }
    };
    for (let r = 0; r < runs.length; r += 2) {
      const k = g(runs, r);
      fast.speeds(k, g(runs, r + 1), dt * g(bx, k), dt * g(bz, k));
    }
    others(fast.anySpeeds);
    for (let r = 0; r < runs.length; r += 2) {
      const k = g(runs, r);
      fast.stresses(k, g(runs, r + 1), dt * g(m, k), dt * g(l, k), dt * g(mu, k));
    }
    others(fast.anyStresses);
  }

  private stepPlain() {
    const { nx, nz, dt, vx, vz, sxx, szz, sxz, bx, bz, m, l, mz, lz, mu, psi, edge, four } = this;
    const [cm2, cm1, cp1, cp2] = this.cols;
    const n2 = 2 * nx;
    const [xw, xh, zw, zh] = this.edges as [Edge, Edge, Edge, Edge];
    const [p0, p1, p2, p3, p4, p5, p6, p7] = psi as [F, F, F, F, F, F, F, F];
    const round = this.round;
    const g = (a: F, k: number) => a[k] as number;
    const g2 = (a: Int32Array, i: number) => a[i] as number;
    const from = round ? 0 : 1;
    const to = round ? nx : nx - 1;
    for (let j = 1; j < nz - 1; j++) {
      const rowEdge = j < edge || j >= nz - 1 - edge;
      for (let i = from, k = j * nx + from; i < to; i++, k++) {
        const inner = i > 1 && i < nx - 2;
        const a = inner ? k - 2 : k + g2(cm2, i);
        const b = inner ? k - 1 : k + g2(cm1, i);
        const c = inner ? k + 1 : k + g2(cp1, i);
        const d = inner ? k + 2 : k + g2(cp2, i);
        let dx: number, dz: number, ex: number, ez: number;
        if (four[k]) {
          dx = C1 * (g(sxx, k) - g(sxx, b)) + C2 * (g(sxx, c) - g(sxx, a));
          dz = C1 * (g(sxz, k) - g(sxz, k - nx)) + C2 * (g(sxz, k + nx) - g(sxz, k - n2));
          ex = C1 * (g(sxz, c) - g(sxz, k)) + C2 * (g(sxz, d) - g(sxz, b));
          ez = C1 * (g(szz, k + nx) - g(szz, k)) + C2 * (g(szz, k + n2) - g(szz, k - nx));
        } else {
          dx = g(sxx, k) - g(sxx, b);
          dz = g(sxz, k) - g(sxz, k - nx);
          ex = g(sxz, c) - g(sxz, k);
          ez = g(szz, k + nx) - g(szz, k);
        }
        if (rowEdge || i < edge || i >= nx - 1 - edge) {
          p0[k] = g(xw.b, i) * g(p0, k) + g(xw.a, i) * dx;
          p1[k] = g(zw.b, j) * g(p1, k) + g(zw.a, j) * dz;
          p2[k] = g(xh.b, i) * g(p2, k) + g(xh.a, i) * ex;
          p3[k] = g(zh.b, j) * g(p3, k) + g(zh.a, j) * ez;
          dx += g(p0, k);
          dz += g(p1, k);
          ex += g(p2, k);
          ez += g(p3, k);
        }
        vx[k] = g(vx, k) + dt * g(bx, k) * (dx + dz);
        vz[k] = g(vz, k) + dt * g(bz, k) * (ex + ez);
      }
    }
    for (let j = 1; j < nz - 1; j++) {
      const rowEdge = j < edge || j >= nz - 1 - edge;
      for (let i = from, k = j * nx + from; i < to; i++, k++) {
        const inner = i > 1 && i < nx - 2;
        const a = inner ? k - 2 : k + g2(cm2, i);
        const b = inner ? k - 1 : k + g2(cm1, i);
        const c = inner ? k + 1 : k + g2(cp1, i);
        const d = inner ? k + 2 : k + g2(cp2, i);
        let ax: number, az: number, bxz: number, bzx: number;
        if (four[k]) {
          ax = C1 * (g(vx, c) - g(vx, k)) + C2 * (g(vx, d) - g(vx, b));
          az = C1 * (g(vz, k) - g(vz, k - nx)) + C2 * (g(vz, k + nx) - g(vz, k - n2));
          bxz = C1 * (g(vx, k + nx) - g(vx, k)) + C2 * (g(vx, k + n2) - g(vx, k - nx));
          bzx = C1 * (g(vz, k) - g(vz, b)) + C2 * (g(vz, c) - g(vz, a));
        } else {
          ax = g(vx, c) - g(vx, k);
          az = g(vz, k) - g(vz, k - nx);
          bxz = g(vx, k + nx) - g(vx, k);
          bzx = g(vz, k) - g(vz, b);
        }
        if (rowEdge || i < edge || i >= nx - 1 - edge) {
          p4[k] = g(xh.b, i) * g(p4, k) + g(xh.a, i) * ax;
          p5[k] = g(zw.b, j) * g(p5, k) + g(zw.a, j) * az;
          p6[k] = g(zh.b, j) * g(p6, k) + g(zh.a, j) * bxz;
          p7[k] = g(xw.b, i) * g(p7, k) + g(xw.a, i) * bzx;
          ax += g(p4, k);
          az += g(p5, k);
          bxz += g(p6, k);
          bzx += g(p7, k);
        }
        sxx[k] = g(sxx, k) + dt * (g(m, k) * ax + g(l, k) * az);
        szz[k] = g(szz, k) + dt * (g(lz, k) * ax + g(mz, k) * az);
        sxz[k] = g(sxz, k) + dt * g(mu, k) * (bxz + bzx);
      }
    }
  }
}
type F = Float32Array;
type Edge = { a: F; b: F };
