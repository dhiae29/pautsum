// SI unit helpers. Everything inside packages/core is SI (m, s, Hz, kg/m³, rad).
// Convert only at the UI edge.
export const mm = 1e-3;
export const us = 1e-6;
export const MHz = 1e6;
export const deg = Math.PI / 180;
export const inch = 25.4e-3;

export const toMm = (m: number): number => m / mm;
export const toUs = (s: number): number => s / us;
export const toDeg = (rad: number): number => rad / deg;
