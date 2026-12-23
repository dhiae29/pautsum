/**
 * Speed of sound in pure water, m/s, 0 to 95 °C (Marczak 1997, polynomial of degree 5). null: outside that range.
 */
export function waterSpeed(celsius: number): number | null {
  if (!(celsius >= 0 && celsius <= 95)) return null;
  const k = [1402.385, 5.038813, -5.799136e-2, 3.287156e-4, -1.398845e-6, 2.78786e-9];
  return k.reduceRight((sum, a) => sum * celsius + a, 0);
}

/** Echoes of a layer in front of the part (water or delay line) return at whole multiples of this time. */
export const layerTime = (length: number, c: number) => (2 * length) / c;
/**
 * Shortest layer that keeps the second echo of the surface behind the back wall echo:
 * 2 w / c1 > 2 t / c, so w > t c1 / c.
 */
export const leastLayer = (wall: number, c1: number, c: number) => (wall * c1) / c;
