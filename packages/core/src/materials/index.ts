import data from './materials.json';

/** A material record. All values SI. `null` means "not entered from a source yet": never guess it. */
export interface Material {
  id: string;
  name: string;
  longitudinal_m_s: number;
  shear_m_s: number | null;
  density_kg_m3: number | null;
  /** Illustrative attenuation at 5 MHz, dB per metre of travel. Scaled linearly with frequency (prototype model, unverified). */
  attenuation_db_per_m_5mhz: number | null;
  /** Illustrative grain-scatter amplitude relative to a side-drilled hole (prototype model, unverified). */
  grain_noise: number | null;
  source: string;
  checked: string;
  /** Field names whose values still need a primary source. */
  unverified: string[];
}

export const MATERIALS: readonly Material[] = data.materials as Material[];

/** Materials a part can be made of: solids with a known shear velocity, without the wedge plastics. */
export const PART_MATERIALS: readonly Material[] = MATERIALS.filter((m) => m.shear_m_s !== null && m.id !== 'acrylic' && m.id !== 'rexolite');

export function getMaterial(id: string): Material {
  const m = MATERIALS.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown material: ${id}`);
  return m;
}

export type WaveMode = 'L' | 'S';

/** Velocity of a wave mode in a material (m/s). Throws for shear in a fluid. */
export function velocity(m: Material, mode: WaveMode): number {
  if (mode === 'L') return m.longitudinal_m_s;
  if (m.shear_m_s === null) throw new Error(`${m.name} does not carry shear waves`);
  return m.shear_m_s;
}

/** Acoustic impedance Z = ρc (Rayl, kg/(m²·s)). Source: standard definition, e.g. Krautkrämer, Ultrasonic Testing of Materials. */
export function impedance(m: Material, mode: WaveMode = 'L'): number | null {
  return m.density_kg_m3 === null ? null : m.density_kg_m3 * velocity(m, mode);
}

/** Normal-incidence pressure reflection and transmission coefficients from medium 1 into medium 2. */
export function normalIncidence(z1: number, z2: number): { R: number; T: number } {
  return { R: (z2 - z1) / (z2 + z1), T: (2 * z2) / (z1 + z2) };
}

/** Attenuation in dB/m at frequency f (Hz), using the prototype's linear frequency scaling. */
export function attenuationDbPerM(m: Material, f: number): number {
  return (m.attenuation_db_per_m_5mhz ?? 0) * (f / 5e6);
}

/** Grain-noise level at frequency f (Hz), prototype scaling f^1.5 (illustrative, unverified). */
export function grainLevel(m: Material, f: number): number {
  return (m.grain_noise ?? 0) * Math.pow(f / 5e6, 1.5);
}
