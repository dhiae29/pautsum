/**
 * Small full-wave solver for tests only: 2D, P and SV, staggered grid, second order (Virieux 1986; PHYSICS.md 10).
 * Units: one cell, density 1, cL = 1. The grid repeats in x, so a run must end before the sound comes round.
 * vx at (i, j); sxx and szz at (i + 1/2, j); sxz at (i, j + 1/2); vz at (i + 1/2, j + 1/2). z grows downwards.
 */
export class FullWave {
  readonly dt = 0.6;
  readonly vx: Float32Array;
  readonly vz: Float32Array;
  readonly sxx: Float32Array;
  readonly szz: Float32Array;
  readonly sxz: Float32Array;
  /** 1 / density for vx and vz, and the three stiffnesses. */
  private readonly bx: Float32Array;
  private readonly bz: Float32Array;
  private readonly m: Float32Array;
  private readonly l: Float32Array;
  private readonly mu: Float32Array;

  constructor(
    readonly nx: number,
    readonly nz: number,
    /** cT / cL. */
    readonly ratio: number,
  ) {
    const n = nx * nz;
    const make = (v = 0) => new Float32Array(n).fill(v);
    [this.vx, this.vz, this.sxx, this.szz, this.sxz] = [make(), make(), make(), make(), make()];
    [this.bx, this.bz, this.m, this.l, this.mu] = [
      make(1),
      make(1),
      make(1),
      make(1 - 2 * ratio * ratio),
      make(ratio * ratio),
    ];
  }

  /** A free surface on row j between two columns. The metal lies below it, above it or on both sides (a crack). */
  free(j: number, side: 'below' | 'above', from = 0, to = this.nx) {
    const { nx, ratio } = this;
    const l = 1 - 2 * ratio * ratio;
    const empty = side === 'below' ? j - 1 : j;
    for (let i = from; i < to; i++) {
      const k = j * nx + i;
      this.bx[k] = 2;
      this.m[k] = (1 - l * l) / 2;
      this.l[k] = NaN;
      this.mu[empty * nx + i] = 0;
      this.bz[empty * nx + i] = 0;
    }
  }

  step() {
    const { nx, nz, dt, vx, vz, sxx, szz, sxz, bx, bz, m, l, mu } = this;
    const g = (a: Float32Array, k: number) => a[k] as number;
    for (let j = 1; j < nz - 1; j++)
      for (let i = 0, k = j * nx; i < nx; i++, k++) {
        const left = i ? k - 1 : k + nx - 1;
        const right = i < nx - 1 ? k + 1 : k - nx + 1;
        vx[k] = g(vx, k) + dt * g(bx, k) * (g(sxx, k) - g(sxx, left) + g(sxz, k) - g(sxz, k - nx));
        vz[k] = g(vz, k) + dt * g(bz, k) * (g(sxz, right) - g(sxz, k) + g(szz, k + nx) - g(szz, k));
      }
    for (let j = 1; j < nz - 1; j++)
      for (let i = 0, k = j * nx; i < nx; i++, k++) {
        const left = i ? k - 1 : k + nx - 1;
        const right = i < nx - 1 ? k + 1 : k - nx + 1;
        const ex = g(vx, right) - g(vx, k);
        const ez = g(vz, k) - g(vz, k - nx);
        const lam = g(l, k);
        if (Number.isNaN(lam)) sxx[k] = g(sxx, k) + dt * g(m, k) * ex;
        else {
          sxx[k] = g(sxx, k) + dt * (g(m, k) * ex + lam * ez);
          szz[k] = g(szz, k) + dt * (lam * ex + g(m, k) * ez);
        }
        sxz[k] = g(sxz, k) + dt * g(mu, k) * (g(vx, k + nx) - g(vx, k) + g(vz, k) - g(vz, left));
      }
  }

  /** Value of a field between its points. dx, dz: where its points lie in the cell. */
  at(field: 'vx' | 'vz', x: number, z: number): number {
    const off = field === 'vz' ? 0.5 : 0;
    const a = this[field];
    const i = Math.floor(x - off);
    const j = Math.floor(z - off);
    const [fx, fz] = [x - off - i, z - off - j];
    const g = (p: number, q: number) => a[q * this.nx + ((p + this.nx) % this.nx)] as number;
    return (
      (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fz) +
      (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fz
    );
  }
}

/** One frequency of a recording between two times, with soft ends. */
export function spectrumAt(
  v: readonly number[],
  dt: number,
  w: number,
  from = 0,
  to = Infinity,
): [number, number] {
  let [re, im] = [0, 0];
  const end = Math.min(to, v.length * dt);
  v.forEach((x, n) => {
    const t = n * dt;
    if (t < from || t > end) return;
    const soft = Math.min(1, (6 * Math.min(t - from, end - t)) / (end - from));
    const k = x * (0.5 - 0.5 * Math.cos(Math.PI * soft)) * dt;
    re += k * Math.cos(w * t);
    im += k * Math.sin(w * t);
  });
  return [re, im];
}
