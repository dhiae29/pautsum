import { conj, div, mul, plus, rootOf, sub, times, turn, type Complex } from './complex.ts';
import { atInterface, type Medium } from './interface.ts';
import { DEG, type Wave } from './waves.ts';

/** The two speeds of a solid. */
export interface Solid {
  cL: number;
  cT: number;
}
const speed = (m: Solid, w: Wave) => (w === 'L' ? m.cL : m.cT);

/** J + iY of order 0 and 1 (Bessel functions). J from a high order down, which is stable, and Y0 from the sum of J. */
function firstTwo(x: number): [Complex, Complex] {
  const top = 2 * Math.ceil((x + 40) / 2);
  const J = new Float64Array(top + 2);
  const at = (k: number) => J[k] as number;
  J[top] = 1e-300;
  for (let k = top; k > 0; k--) {
    J[k - 1] = ((2 * k) / x) * at(k) - at(k + 1);
    if (Math.abs(at(k - 1)) > 1e200) for (let j = k - 1; j <= top; j++) J[j] = at(j) * 1e-200;
  }
  let sum = at(0);
  for (let k = 2; k <= top; k += 2) sum += 2 * at(k);
  for (let k = 0; k <= top; k++) J[k] = at(k) / sum;
  const euler = 0.5772156649015329;
  let t = 0;
  for (let k = 1; 2 * k <= top; k++) t += ((k % 2 ? -1 : 1) * at(2 * k)) / k;
  const Y0 = (2 / Math.PI) * (Math.log(x / 2) + euler) * at(0) - (4 / Math.PI) * t;
  const Y1 = (at(1) * Y0 - 2 / (Math.PI * x)) / at(0);
  return [
    [at(0), Y0],
    [at(1), Y1],
  ];
}
/**
 * The Hankel functions H(n) of one size x, order after order. They grow without limit with n, but only three things of
 * them are needed: H(n-1) / H(n), which follows from H(n+1) = 2n/x H(n) - H(n-1), the turn conj(H(n)) / H(n), and
 * 1 / H(n). So nothing overflows at any size.
 */
interface Orders {
  q: Complex;
  next: Complex;
  turned: Complex;
  under: Complex;
}
const orders = (x: number): Orders => {
  const [h0, h1] = firstTwo(x);
  return {
    q: div(times(h1, -1), h0),
    next: div(h0, h1),
    turned: div(conj(h0), h0),
    under: div([1, 0], h0),
  };
};
const nextOrder = (r: Orders, x: number, n: number) => {
  r.q = n === 1 ? r.next : div([1, 0], sub([(2 * (n - 1)) / x, 0], r.q));
  r.turned = mul(r.turned, div(r.q, conj(r.q)));
  r.under = mul(r.under, r.q);
};
/** C and D of PHYSICS.md 6.1, over H(n). Orders over the number of waves round the hole add nothing. */
const walls = (be: number) => ({
  c: (q: Complex, v: number, n: number) => sub([n * n + n - (be * be) / 2, 0], times(q, v)),
  d: (q: Complex, v: number, n: number) => sub([n * n + n, 0], times(q, n * v)),
  terms: Math.ceil(be + 4 * Math.cbrt(be) + 10),
});

/**
 * The shear wave that leaves a round hole struck by L, exact (PHYSICS.md 6.1). `on`: angle in radians from the way on
 * of the L wave to the way out; the shear wave moves towards larger angles. Same meaning of S as below. L from T
 * follows by reciprocity: the same with both directions changed over, times (cT / cL)^2.
 */
export function holeChanged(on: number, f: number, radius: number, solid: Solid): Complex {
  const al = ((2 * Math.PI * f) / solid.cL) * radius;
  const be = ((2 * Math.PI * f) / solid.cT) * radius;
  const [A, B] = [orders(al), orders(be)];
  const { c, d, terms } = walls(be);
  let sum: Complex = [0, 0];
  for (let n = 1; n <= terms; n++) {
    nextOrder(A, al, n);
    nextOrder(B, be, n);
    const over = sub(mul(c(A.q, al, n), c(B.q, be, n)), mul(d(A.q, al, n), d(B.q, be, n)));
    const share = div(mul(A.under, B.under), over);
    sum = plus(sum, times(share, 2 * n * (n * n - 1 - (be * be) / 2) * Math.sin(n * on)));
  }
  // B(n) = 2 i n (n^2 - 1 - be^2 / 2) / (pi D), and S = -(cL / cT) exp(-i pi / 4) / pi times the sum.
  return mul(sum, times(mul([0, 1], turn(-Math.PI / 4)), (-2 * (be / al)) / (Math.PI * Math.PI)));
}

/**
 * Echo of a round hole across the beam, exact (PHYSICS.md 6.1: Lopez-Sanchez et al. 2005, Brind et al. 1984, as coded
 * in arim). The same wave comes back. `turned` is the angle in radians between the way back to the source and the way
 * out; 0 is an echo. The result S belongs to u = u0 S sqrt(wavelength / r).
 */
export function holeScatter(wave: Wave, turned: number, f: number, radius: number, solid: Solid): Complex {
  const al = ((2 * Math.PI * f) / solid.cL) * radius;
  const be = ((2 * Math.PI * f) / solid.cT) * radius;
  // The wave that arrives first, the other one second: the two series have the same form.
  const [x, y] = wave === 'L' ? [al, be] : [be, al];
  const [A, B] = [orders(x), orders(y)];
  const { c, d, terms } = walls(be);
  let sum: Complex = [0, 0];
  for (let n = 0; n <= terms; n++) {
    if (n) {
      nextOrder(A, x, n);
      nextOrder(B, y, n);
    }
    const [c1, d1] = [c(B.q, y, n), d(B.q, y, n)];
    const back = conj(A.q);
    const over = sub(mul(c(A.q, x, n), c1), mul(d(A.q, x, n), d1));
    const under = mul(A.turned, sub(mul(c(back, x, n), c1), mul(d(back, x, n), d1)));
    const term = mul([0, 1 / (2 * x)], plus([1, 0], div(under, over)));
    sum = plus(sum, times(term, (n ? 2 : 1) * Math.cos(n * (turned + Math.PI))));
  }
  return mul(sum, times([1, 1], (Math.SQRT1_2 * x) / Math.PI));
}

/** Speed of the surface wave: the root of (2 - c²/cT²)² = 4 sqrt(1 - c²/cL²) sqrt(1 - c²/cT²) (PHYSICS.md W01). */
export function surfaceSpeed({ cL, cT }: Solid): number {
  const miss = (c: number) =>
    (2 - (c / cT) ** 2) ** 2 - 4 * Math.sqrt(1 - (c / cL) ** 2) * Math.sqrt(1 - (c / cT) ** 2);
  let [lo, hi] = [0.5 * cT, 0.99999 * cT];
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (miss(lo) * miss(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/**
 * The factor K of the tip formula. Where the path crosses the cut, the integral is its principal value plus half a
 * turn round the pole, which gives K a phase. The code of arim leaves that phase out. Without it, shear beyond the
 * critical angle does not meet the Kirchhoff wave of the face (case S11).
 */
function factorK(x: number, kp: number, ks: number): Complex {
  const g = (v: number) =>
    Math.atan(
      (4 * v * v * Math.sqrt(Math.max(0, v * v - kp * kp)) * Math.sqrt(Math.max(0, ks * ks - v * v))) /
        (2 * v * v - ks * ks) ** 2,
    );
  const b = -x;
  const cut = b > kp && b < ks;
  const g0 = cut ? g(b) : 0;
  const [m, h, n] = [(kp + ks) / 2, (ks - kp) / 2, 600];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const t = -Math.PI / 2 + ((i + 0.5) * Math.PI) / n;
    const v = m + h * Math.sin(t);
    s += ((g(v) - g0) / (v - b)) * h * Math.cos(t);
  }
  return times(
    turn(g0),
    Math.exp(-((s * Math.PI) / n + (cut ? g0 * Math.log((ks - b) / (b - kp)) : 0)) / Math.PI),
  );
}

const memoK = new Map<string, Complex>();
/** K for an angle to the crack face, kept for each tenth of a degree. */
function K(solid: Solid, k: number, angle: number, kp: number, ks: number) {
  const step = Math.round(angle / DEG / 0.1);
  const key = `${solid.cL} ${solid.cT} ${k} ${step}`;
  let v = memoK.get(key);
  if (v === undefined) {
    if (memoK.size > 50_000) memoK.clear();
    v = factorK(-k * Math.cos(step * 0.1 * DEG), kp, ks);
    memoK.set(key, v);
  }
  return v;
}

/**
 * Wave from the tip of a crack (PHYSICS.md 6.3: Ogilvy and Temple 1983, Achenbach and Gautesen 1977, as coded in
 * arim). Wave `a` arrives, wave `b` leaves. Both angles in radians, from the crack face, 0 to 2 pi: `from` points
 * back to the source, `to` goes out. Same meaning of S as in holeScatter. It has no limit in the directions of the
 * mirror and of the shadow.
 */
export function tipScatter(a: Wave, from: number, b: Wave, to: number, solid: Solid): Complex {
  // Change of wave the other way round: reciprocity, checked with the exact hole series.
  if (a === 'T' && b === 'L') return times(tipScatter('L', to, 'T', from, solid), (solid.cT / solid.cL) ** 2);
  const [kp, ks, k0] = [1e4 / solid.cL, 1e4 / solid.cT, 1e4 / surfaceSpeed(solid)];
  const { sin, cos } = Math;
  const [ka, kb] = [a === 'L' ? kp : ks, b === 'L' ? kp : ks];
  const below =
    2 *
    Math.PI *
    (ks * ks - kp * kp) *
    (kb * cos(to) + ka * cos(from)) *
    (k0 - kb * cos(to)) *
    (k0 - ka * cos(from));
  const bothK = mul(K(solid, kb, to, kp, ks), K(solid, ka, from, kp, ks));
  const [pa, pb] = [2 * (kp * cos(from)) ** 2 - ks * ks, 2 * (kp * cos(to)) ** 2 - ks * ks];
  let above: Complex;
  if (a !== b)
    // The factor (cL / cT)^1.5 is ours: without it the formula breaks reciprocity (PHYSICS.md 6.3, case S25).
    above = times(
      sub(times(rootOf(kp - ks * cos(to)), Math.sqrt(2 * kp) * pa * sin(2 * to)), [
        4 *
          kp *
          kp *
          Math.sqrt(2 * ks) *
          cos(from / 2) *
          cos(from) *
          sin(to / 2) *
          cos(2 * to) *
          Math.sqrt(ks - kp * cos(from)),
        0,
      ]),
      (Math.sqrt(kp / ks) * ks * ks * sin(from / 2) * (ks / kp) ** 1.5) / 2,
    );
  else if (a === 'L')
    above = [
      kp *
        sin(from / 2) *
        (sin(to / 2) * pa * pb +
          2 *
            kp ** 3 *
            cos(from / 2) *
            cos(from) *
            sin(2 * to) *
            Math.sqrt(ks - kp * cos(to)) *
            Math.sqrt(ks - kp * cos(from))),
      0,
    ];
  else
    above = times(
      plus(
        [ks * cos(2 * from) * cos(2 * to) * sin(to / 2), 0],
        times(
          mul(rootOf(kp - ks * cos(to)), rootOf(kp - ks * cos(from))),
          2 * cos(from / 2) * cos(from) * sin(2 * to),
        ),
      ),
      ks ** 4 * sin(from / 2),
    );
  return mul(div(times(above, 1 / below), bothK), turn(Math.PI / 4));
}

/** Reflection at a free surface for each quarter degree of incidence, 0 to 90. */
const memoR = new Map<string, Float64Array>();
function reflection(solid: Solid, wave: Wave, angle: number): [RL: Complex, RT: Complex] {
  const key = `${wave} ${solid.cL} ${solid.cT}`;
  let table = memoR.get(key);
  if (!table) {
    table = new Float64Array(4 * 362);
    for (let i = 0; i < 362; i++) {
      const p = Math.sin(Math.min(89.99, i / 4) * DEG) / speed(solid, wave);
      const { RL, RT } = atInterface({ rho: 1, ...solid }, null, wave, p).amplitude;
      table.set([...RL, ...RT], 4 * i);
    }
    memoR.set(key, table);
  }
  const at = Math.min(90, angle / DEG) * 4;
  const i = Math.floor(at);
  const f = at - i;
  const v = (k: number) => (table[4 * i + k] as number) * (1 - f) + (table[4 * i + 4 + k] as number) * f;
  return [
    [v(0), v(1)],
    [v(2), v(3)],
  ];
}

/** Direction of movement of a wave that goes along d. Shear moves square to it, to one side: (dz, -dx). */
const moves = (w: Wave, dx: number, dz: number): [number, number] => (w === 'L' ? [dx, dz] : [dz, -dx]);

/**
 * What one piece of a free face gives back, by the Kirchhoff rule: the face moves as an endless flat face would
 * (PHYSICS.md 6.2 and 7; Auld 1979). Wave a arrives along `a`, and is heard by a probe whose own wave would arrive
 * along `b`. n: normal of the face, length 1, out of the flaw. For a flat face struck squarely by L it is 2 cL.
 * Multiply by the two fields and the area.
 */
export function faceEcho(
  solid: Solid,
  waveA: Wave,
  a: readonly [number, number],
  waveB: Wave,
  b: readonly [number, number],
  n: readonly [number, number],
): Complex {
  // The face is lit from the side where a comes from.
  const side = a[0] * n[0] + a[1] * n[1] > 0 ? -1 : 1;
  const [nx, nz] = [n[0] * side, n[1] * side];
  // Own axes: t along the face, depth away from it into the flaw.
  const deepA = -(a[0] * nx + a[1] * nz);
  const [tx, tz] = [nz, -nx];
  const along = a[0] * tx + a[1] * tz;
  const c = speed(solid, waveA);
  const angle = Math.acos(Math.min(1, deepA));
  const [RL, RT] = reflection(solid, waveA, angle);
  const s = Math.sign(along) || 1;
  const p = Math.abs(along) / c;
  // Axes of atInterface: x along the wall in the direction of travel, z towards the wall.
  const ua = moves(waveA, Math.abs(along), deepA);
  const qL = rootOf(1 / solid.cL ** 2 - p * p);
  const qT = rootOf(1 / solid.cT ** 2 - p * p);
  // Reflected L moves along (p, -qL) cL, reflected T along (-qT, -p) cT.
  const ux = plus(plus([ua[0], 0], times(RL, p * solid.cL)), times(mul(RT, qT), -solid.cT));
  const uz = plus(plus([ua[1], 0], times(mul(RL, qL), -solid.cL)), times(RT, -p * solid.cT));
  // Wave b in the same axes, and the force it puts on the face.
  const bx = (b[0] * tx + b[1] * tz) * s;
  const bz = -(b[0] * nx + b[1] * nz);
  const ub = moves(waveB, bx, bz);
  const { cL, cT } = solid;
  const force: [number, number] =
    waveB === 'L'
      ? [(2 * cT * cT * bz * bx) / cL, (cL * cL - 2 * cT * cT + 2 * cT * cT * bz * bz) / cL]
      : [cT * (bz * ub[0] + ub[1] * bx), 2 * cT * bz * ub[1]];
  // Axes that are mirrored turn a shear wave round. With one shear wave the product turns with it.
  const sign = waveA === waveB ? 1 : -s;
  return times(plus(times(ux, force[0]), times(uz, force[1])), sign);
}

/**
 * What a piece of a flat bond between two metals gives back, by the same rule: of the wave that arrives along `a` the
 * share R goes back as the same wave (atInterface, both metals held together), and the reciprocity integral over the
 * movement u and the force F of that wave is u_R F_b - F_R u_b (Auld 1979). With a free face behind it this is faceEcho
 * at the mirror angle: 2 cL when struck squarely. n: normal of the bond. 0 when both waves come from different sides.
 */
export function bondEcho(
  from: Medium,
  beyond: Medium | null,
  wave: Wave,
  a: readonly [number, number],
  b: readonly [number, number],
  n: readonly [number, number],
): Complex {
  const side = a[0] * n[0] + a[1] * n[1] > 0 ? 1 : -1;
  const [nx, nz] = [n[0] * side, n[1] * side];
  const deep = Math.min(1, a[0] * nx + a[1] * nz);
  const bz = b[0] * nx + b[1] * nz;
  if (bz <= 0) return [0, 0];
  const s = Math.sign(a[0] * nz - a[1] * nx) || 1;
  const sin = Math.sqrt(1 - deep * deep);
  const { amplitude } = atInterface(from, beyond, wave, sin / speed(from, wave), true);
  const bx = (b[0] * nz - b[1] * nx) * s;
  const force = (x: number, z: number): [number, number] => {
    const u = moves(wave, x, z);
    const { cL, cT } = from;
    return wave === 'L'
      ? [(2 * cT * cT * z * x) / cL, (cL * cL - 2 * cT * cT + 2 * cT * cT * z * z) / cL]
      : [cT * (z * u[0] + u[1] * x), 2 * cT * z * u[1]];
  };
  const [u, F] = [moves(wave, sin, -deep), force(sin, -deep)];
  const [ub, Fb] = [moves(wave, bx, bz), force(bx, bz)];
  return times(
    wave === 'L' ? amplitude.RL : amplitude.RT,
    u[0] * Fb[0] + u[1] * Fb[1] - F[0] * ub[0] - F[1] * ub[1],
  );
}

export type Vector = readonly [number, number, number];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The same in space, for one kind of wave that arrives along a and is heard along b. ua and ub: the directions in which
 * they move, length 1. A shear wave that meets the face aslant is split: the part that moves in the plane of the ray
 * and the normal reflects as above, the part that moves along the face reflects whole (Auld 1979; PHYSICS.md 6.2).
 */
export function faceEcho3(
  solid: Solid,
  wave: Wave,
  a: Vector,
  ua: Vector,
  b: Vector,
  ub: Vector,
  n: Vector,
): Complex {
  // Into the flaw, away from the side where a comes from.
  const side = dot(a, n) > 0 ? 1 : -1;
  const N: Vector = [n[0] * side, n[1] * side, n[2] * side];
  const deep = Math.min(1, dot(a, N));
  const flat: Vector = [a[0] - deep * N[0], a[1] - deep * N[1], a[2] - deep * N[2]];
  const sin = Math.hypot(...flat);
  // Struck squarely, every direction along the face is as good: the one of the movement.
  const from: Vector = sin > 1e-6 ? flat : wave === 'T' ? ua : Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const over = dot(from, N);
  const raw: Vector = [from[0] - over * N[0], from[1] - over * N[1], from[2] - over * N[2]];
  const l = Math.hypot(...raw) || 1;
  const t: Vector = [raw[0] / l, raw[1] / l, raw[2] / l];
  const h: Vector = [N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]];
  const { cL, cT } = solid;
  const c = speed(solid, wave);
  const p = sin / c;
  const [RL, RT] = reflection(solid, wave, Math.acos(deep));
  const m = moves(wave, sin, deep);
  const inPlane = wave === 'L' ? 1 : m[0] * dot(ua, t) + m[1] * dot(ua, N);
  const beside = wave === 'L' ? 0 : 2 * dot(ua, h);
  const qL = rootOf(1 / cL ** 2 - p * p);
  const qT = rootOf(1 / cT ** 2 - p * p);
  const ut = times(plus(plus([m[0], 0], times(RL, p * cL)), times(mul(RT, qT), -cT)), inPlane);
  const uN = times(plus(plus([m[1], 0], times(mul(RL, qL), -cL)), times(RT, -p * cT)), inPlane);
  // Force of wave b on the face.
  const bN = dot(b, N);
  const on = (v: Vector) =>
    wave === 'L'
      ? ((cL * cL - 2 * cT * cT) * dot(N, v) + 2 * cT * cT * bN * dot(b, v)) / cL
      : cT * (bN * dot(ub, v) + dot(ub, N) * dot(b, v));
  return plus(plus(times(ut, on(t)), times(uN, on(N))), [beside * on(h), 0]);
}
