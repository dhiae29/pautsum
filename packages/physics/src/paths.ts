/** A flat layer the sound crosses: thickness in metres and the speed of its wave. */
export type Layer = readonly [h: number, c: number];

/**
 * Least-time path through flat layers, one after the other; a skip is the same wall again. Snell's law gives every
 * layer the same p = sin(angle) / c, and the sum of h tan(angle) must be x (PHYSICS.md 4.2). That sum only grows with
 * p, so halving always finds it.
 */
export function layered(layers: readonly Layer[], x: number): { time: number; p: number } {
  const far = Math.abs(x);
  const top = 1 / Math.max(...layers.filter(([h]) => h > 0).map(([, c]) => c));
  const reach = (p: number) =>
    layers.reduce((sum, [h, c]) => sum + (h * p * c) / Math.sqrt(Math.max(1e-300, 1 - p * p * c * c)), 0);
  let [lo, hi] = [0, top];
  for (let i = 0; i < 200 && hi - lo > 1e-17 * top; i++) {
    const mid = (lo + hi) / 2;
    if (reach(mid) < far) lo = mid;
    else hi = mid;
  }
  const p = (lo + hi) / 2;
  // h q + p x instead of the sum of lengths: an error in p then changes the time only by its square.
  const time = layers.reduce((sum, [h, c]) => sum + h * Math.sqrt(Math.max(0, 1 / (c * c) - p * p)), p * far);
  return { time, p: x < 0 ? -p : p };
}

/** Where f changes from below zero to above zero, between a and b. f(a) < 0 < f(b) must hold. */
export function root(f: (v: number) => number, a: number, b: number, exact = 1e-13): number {
  let [lo, hi] = [a, b];
  let [flo, fhi] = [f(lo), f(hi)];
  if (flo >= 0) return lo;
  if (fhi <= 0) return hi;
  let side = 0;
  for (let i = 0; i < 200 && Math.abs(hi - lo) > exact; i++) {
    // False position, with halving when one end does not move (Illinois rule).
    const mid = i % 8 === 7 ? (lo + hi) / 2 : (lo * fhi - hi * flo) / (fhi - flo);
    const v = f(mid);
    if (v === 0) return mid;
    if (v < 0) {
      [lo, flo] = [mid, v];
      if (side === -1) fhi /= 2;
      side = -1;
    } else {
      [hi, fhi] = [mid, v];
      if (side === 1) flo /= 2;
      side = 1;
    }
  }
  return (lo + hi) / 2;
}
