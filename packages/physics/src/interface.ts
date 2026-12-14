import type { Wave } from './waves.ts';

/** cT = 0: a fluid. */
export interface Medium {
  rho: number;
  cL: number;
  cT: number;
}
export type Complex = readonly [re: number, im: number];

/** What leaves an interface. R: back into the first medium, T: into the second. Displacement ratios. */
export interface Coefficients {
  amplitude: { RL: Complex; RT: Complex; TL: Complex; TT: Complex };
  /** Share of the energy that arrives. The four add up to 1. */
  energy: { RL: number; RT: number; TL: number; TT: number };
}
type Name = keyof Coefficients['energy'];

const mul = (a: Complex, b: Complex): Complex => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const sub = (a: Complex, b: Complex): Complex => [a[0] - b[0], a[1] - b[1]];
const div = (a: Complex, b: Complex): Complex => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const times = (a: Complex, k: number): Complex => [a[0] * k, a[1] * k];
const plus = (a: Complex, b: Complex): Complex => [a[0] + b[0], a[1] + b[1]];
const size2 = (a: Complex) => a[0] * a[0] + a[1] * a[1];

/** Vertical slowness. Beyond the critical angle it is imaginary, so that the wave dies away from the interface. */
const vertical = (c: number, p: number): Complex => {
  const q2 = 1 / (c * c) - p * p;
  return q2 >= 0 ? [Math.sqrt(q2), 0] : [0, Math.sqrt(-q2)];
};

/** Displacement and traction of a wave with amplitude 1, going up or down. x along the interface, z into medium 2. */
function wave(m: Medium, mode: Wave, down: 1 | -1, p: number) {
  const c = mode === 'L' ? m.cL : m.cT;
  const q = vertical(c, p);
  const qz = times(q, down);
  const along: Complex = [p * c, 0];
  const deep = times(qz, c);
  const [ux, uz] = mode === 'L' ? [along, deep] : [deep, times(along, -1)];
  const mu = m.rho * m.cT * m.cT;
  const lambda = m.rho * m.cL * m.cL - 2 * mu;
  const strain = plus(times(ux, p), mul(qz, uz));
  return {
    ux,
    uz,
    szz: plus(times(strain, lambda), times(mul(qz, uz), 2 * mu)),
    sxz: times(plus(mul(qz, ux), times(uz, p)), mu),
    flux: m.rho * c * c * q[0],
  };
}

/** Solves a small complex system by elimination with the largest pivot. */
function solve(rows: Complex[][]): Complex[] {
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let r = i + 1; r < n; r++)
      if (size2(rows[r]?.[i] as Complex) > size2(rows[best]?.[i] as Complex)) best = r;
    [rows[i], rows[best]] = [rows[best] as Complex[], rows[i] as Complex[]];
    const row = rows[i] as Complex[];
    const pivot = row[i] as Complex;
    for (let k = i; k <= n; k++) row[k] = div(row[k] as Complex, pivot);
    rows.forEach((other, r) => {
      if (r === i) return;
      const f = other[i] as Complex;
      for (let k = i; k <= n; k++) other[k] = sub(other[k] as Complex, mul(f, row[k] as Complex));
    });
  }
  return rows.map((r) => r[n] as Complex);
}

/**
 * Reflection and transmission of a plane wave at a flat interface, from the conditions of PHYSICS.md 2.1 (Aki and
 * Richards 1980; Schmerr 2016). p = sin(angle) / c. `to` null: nothing behind it. `held` false: the couplant between
 * two solids lets them slide.
 */
export function atInterface(
  from: Medium,
  to: Medium | null,
  incident: Wave,
  p: number,
  held = false,
): Coefficients {
  const solid1 = from.cT > 0;
  const solid2 = !!to && to.cT > 0;
  const out: [Name, ReturnType<typeof wave>, side: 1 | 2][] = [['RL', wave(from, 'L', -1, p), 1]];
  if (solid1) out.push(['RT', wave(from, 'T', -1, p), 1]);
  if (to) out.push(['TL', wave(to, 'L', 1, p), 2]);
  if (to && solid2) out.push(['TT', wave(to, 'T', 1, p), 2]);
  const come = wave(from, incident, 1, p);

  type Part = 'ux' | 'uz' | 'szz' | 'sxz';
  const rows: Complex[][] = [];
  /** Value in medium 1 minus value in medium 2 is zero. `only`: the value on that side alone is zero. */
  const condition = (part: Part, only?: 1 | 2) => {
    // Displacements and stresses differ by ten powers of ten. One size keeps the elimination exact.
    const k = part === 'ux' || part === 'uz' ? 1 : 1 / (from.rho * from.cL);
    const row = out.map(([, w, side]): Complex =>
      only && only !== side ? [0, 0] : times(w[part], side === 1 ? k : -k),
    );
    row.push(only === 2 ? [0, 0] : times(come[part], -k));
    rows.push(row);
  };
  condition('szz');
  if (to) condition('uz');
  if (solid1 && solid2 && held) {
    condition('sxz');
    condition('ux');
  } else {
    if (solid1) condition('sxz', 1);
    if (solid2) condition('sxz', 2);
  }

  const amplitude: Coefficients['amplitude'] = { RL: [0, 0], RT: [0, 0], TL: [0, 0], TT: [0, 0] };
  const energy = { RL: 0, RT: 0, TL: 0, TT: 0 };
  solve(rows).forEach((a, i) => {
    const [name, w] = out[i] as (typeof out)[number];
    amplitude[name] = a;
    energy[name] = (size2(a) * w.flux) / come.flux;
  });
  return { amplitude, energy };
}

export const size = (a: Complex) => Math.sqrt(size2(a));
