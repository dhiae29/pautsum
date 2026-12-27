/** One flaw of known size that an inspector looked for. */
export interface Try {
  size: number;
  found: boolean;
}
export interface Pod {
  /** Chance to find a flaw of this size, and its lower 95 % limit, one-sided. */
  at: (size: number) => { chance: number; low: number };
  /** Size found half of the time, and nine times of ten. */
  a50: number;
  a90: number;
  /** Size where even the lower 95 % limit reaches 90 %. null: these readings are too few to say. */
  a9095: number | null;
  b0: number;
  b1: number;
  /** Standard errors of both. */
  errors: [number, number];
  deviance: number;
}
/**
 * few: less than three found or three missed. apart: every size above some limit is found and every smaller one missed,
 * so the curve has no slope of its own. falls: larger flaws are not found more often.
 */
export type NoPod = 'few' | 'apart' | 'falls';

/** 95 % of a normal curve lies below this many standard errors. */
const SURE = 1.6448536269514722;
const NINE = Math.log(9);

/**
 * Probability of detection from found and missed: ln(p / (1 - p)) = b0 + b1 ln(size), by the largest likelihood. This
 * is the log-odds model for hit and miss of Berens (ASM Handbook 17, 1989) and MIL-HDBK-1823A, appendix G. The lower
 * limit is the simple one of Wald: fit minus 1.645 standard errors. raw: the size itself in place of its logarithm.
 */
export function podOf(tries: readonly Try[], raw = false): Pod | NoPod {
  const x = tries.map(({ size }) => (raw ? size : Math.log(size)));
  const hits = tries.filter((t) => t.found).length;
  if (hits < 3 || tries.length - hits < 3) return 'few';
  const of = (found: boolean) => x.filter((_, i) => tries[i]?.found === found);
  const [yes, no] = [of(true), of(false)];
  if (Math.min(...yes) >= Math.max(...no) || Math.max(...yes) <= Math.min(...no)) return 'apart';

  // Counted from the middle: the two unknowns then hardly pull on each other, and Newton's steps stay small.
  const mid = x.reduce((a, b) => a + b, 0) / x.length;
  let [a, b] = [Math.log(hits / (tries.length - hits)), 0];
  let [i00, i01, i11] = [0, 0, 0];
  const p = (v: number) => 1 / (1 + Math.exp(-a - b * (v - mid)));
  const sums = () => {
    let [g0, g1] = [0, 0];
    [i00, i01, i11] = [0, 0, 0];
    x.forEach((v, i) => {
      const [q, d] = [p(v), v - mid];
      const miss = (tries[i]?.found ? 1 : 0) - q;
      g0 += miss;
      g1 += miss * d;
      i00 += q * (1 - q);
      i01 += q * (1 - q) * d;
      i11 += q * (1 - q) * d * d;
    });
    return [g0, g1] as const;
  };
  const likely = () => x.reduce((s, v, i) => s + Math.log(tries[i]?.found ? p(v) : 1 - p(v)), 0);
  for (let round = 0; round < 100; round++) {
    const before = likely();
    const [g0, g1] = sums();
    const det = i00 * i11 - i01 * i01;
    let [da, db] = [(i11 * g0 - i01 * g1) / det, (i00 * g1 - i01 * g0) / det];
    const [a0, b0] = [a, b];
    // A step that makes the readings less likely was too long.
    for (let half = 0; half < 40; half++) {
      [a, b] = [a0 + da, b0 + db];
      if (likely() >= before - 1e-12) break;
      [da, db] = [da / 2, db / 2];
    }
    if (Math.abs(da) + Math.abs(db) < 1e-10) break;
  }
  sums();
  const det = i00 * i11 - i01 * i01;
  const [v00, v01, v11] = [i11 / det, -i01 / det, i00 / det];
  if (!raw && b <= 0) return 'falls';
  const back = (v: number) => (raw ? v : Math.exp(v));
  const under = (d: number) => a + b * d - SURE * Math.sqrt(Math.max(0, v00 + 2 * v01 * d + v11 * d * d));
  const chance = (y: number) => 1 / (1 + Math.exp(-y));
  // The lower limit first rises and, when the slope is unsure, falls again: only its first way over 90 % counts.
  let a9095: number | null = null;
  if (b > SURE * Math.sqrt(v11)) {
    let [lo, hi] = [(NINE - a) / b, (NINE - a) / b + 1];
    for (let i = 0; i < 60 && under(hi) < NINE; i++) hi += hi - lo;
    if (under(hi) >= NINE) {
      for (let i = 0; i < 80; i++) {
        const m = (lo + hi) / 2;
        if (under(m) < NINE) lo = m;
        else hi = m;
      }
      a9095 = back(hi + mid);
    }
  }
  return {
    at: (size) => {
      const d = (raw ? size : Math.log(size)) - mid;
      return { chance: chance(a + b * d), low: chance(under(d)) };
    },
    a50: back(mid - a / b),
    a90: back(mid + (NINE - a) / b),
    a9095,
    b0: a - b * mid,
    b1: b,
    errors: [Math.sqrt(v00 - 2 * v01 * mid + v11 * mid * mid), Math.sqrt(v11)],
    deviance: -2 * likely(),
  };
}
