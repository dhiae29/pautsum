import { DEG } from '../waves.ts';

/**
 * Length of one leg of a beam in the part, metres, from one face to the next: T / cos(angle). The beam keeps its angle
 * at each bounce (law of reflection), so every leg has the same length (Krautkramer 1990, ch. 2).
 */
export const legLength = (thickness: number, angle: number) => thickness / Math.cos(angle * DEG);

/**
 * Distance along the surface from one bounce to the next, metres, for one full skip: 2 T tan(angle). Each leg moves
 * T tan(angle) along the part (same source as legLength).
 */
export const skipSpacing = (thickness: number, angle: number) => 2 * thickness * Math.tan(angle * DEG);
