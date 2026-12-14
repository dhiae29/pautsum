export type Complex = readonly [re: number, im: number];

export const conj = (a: Complex): Complex => [a[0], -a[1]];
export const mul = (a: Complex, b: Complex): Complex => [
  a[0] * b[0] - a[1] * b[1],
  a[0] * b[1] + a[1] * b[0],
];
export const sub = (a: Complex, b: Complex): Complex => [a[0] - b[0], a[1] - b[1]];
export const plus = (a: Complex, b: Complex): Complex => [a[0] + b[0], a[1] + b[1]];
export const div = (a: Complex, b: Complex): Complex => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
export const times = (a: Complex, k: number): Complex => [a[0] * k, a[1] * k];
export const size2 = (a: Complex) => a[0] * a[0] + a[1] * a[1];
export const size = (a: Complex) => Math.sqrt(size2(a));
export const turn = (phase: number): Complex => [Math.cos(phase), Math.sin(phase)];
/** Root of a real number. */
export const rootOf = (x: number): Complex => (x >= 0 ? [Math.sqrt(x), 0] : [0, Math.sqrt(-x)]);
