// UT workspace state and the derived setup. Everything here is SI; display conversion happens in the views.
import {
  getMaterial, velocity, wedgeAngleFor, wedgeOnPart, fluidSolidEnergy, attenuationDbPerM, grainLevel, generateGrain,
  beamHalfAngle, beamHalfAngleRect, sortDac, BLOCKS, LIBRARY, PART_MATERIALS, type LibraryRecord, type Profile, type BlockRecord, type ConventionalSetup, type Reflector, type WedgeResult, type DacPoint, type Material, mm, MHz, deg,
} from '@ultrasim/core';

export interface UtState {
  materialId: string;
  /** User overrides of the part velocities (m/s); null = library value. */
  cLOverride: number | null;
  cSOverride: number | null;
  attenuation: boolean;
  probeKind: 'straight' | 'angle';
  frequency: number;
  /** Crystal diameter, or for a rectangular crystal its side in the beam plane. */
  crystalD: number;
  crystalShape: 'circular' | 'rect';
  /** Rectangular crystal: side across the beam plane. */
  crystalB: number;
  /** Library record the probe came from (null = set by hand). */
  libraryId: string | null;
  /** Part: generic plate (thickness, length, user reflectors) or a block from library/blocks.ts. */
  blockId: string;
  bandwidth: number;
  wedgeMaterialId: 'acrylic' | 'rexolite';
  /** Nominal refracted angle in the part (rad), as printed on angle probes. */
  nominalAngle: number;
  waveMode: 'S' | 'L';
  crystalHeight: number;
  thickness: number;
  blockLength: number;
  indexX: number;
  reflectors: Reflector[];
  legs: number;
  grain: boolean;
  seed: number;
  gain: number;
  range: number;
  rf: boolean;
  gateA: { start: number; width: number; threshold: number };
  gateB: { start: number; width: number; threshold: number };
  gateMode: 'peak' | 'flank';
  dac: DacPoint[];
  tcg: boolean;
}

export const DEFAULT_STATE: UtState = {
  materialId: 'carbon-steel', cLOverride: null, cSOverride: null, attenuation: true,
  probeKind: 'angle', frequency: 4 * MHz, crystalD: 10 * mm, crystalShape: 'circular', crystalB: 10 * mm, libraryId: null, blockId: 'plate-generic', bandwidth: 0.6,
  wedgeMaterialId: 'acrylic', nominalAngle: 60 * deg, waveMode: 'S', crystalHeight: 10 * mm,
  thickness: 25 * mm, blockLength: 200 * mm, indexX: 60 * mm,
  // Ø3 mm hole at mid-wall, placed on the second leg of the 60° beam (sound path 75 mm).
  reflectors: [{ kind: 'sdh', x: 60 * mm + 37.5 * mm * Math.tan(60 * deg), z: 12.5 * mm, d: 3 * mm }],
  legs: 3, grain: false, seed: 11,
  gain: 30, range: 125 * mm, rf: false,
  gateA: { start: 70 * mm, width: 30 * mm, threshold: 0.2 },
  gateB: { start: 100 * mm, width: 20 * mm, threshold: 0.2 },
  gateMode: 'peak', dac: [], tcg: false,
};

export interface Preset { id: string; state: Partial<UtState> }
export const PRESETS: Preset[] = [
  { id: 'straight-bw', state: { probeKind: 'straight', frequency: 5 * MHz, crystalD: 10 * mm, thickness: 100 * mm, indexX: 100 * mm, reflectors: [], range: 250 * mm, gain: 14, gateA: { start: 90 * mm, width: 20 * mm, threshold: 0.2 }, gateB: { start: 190 * mm, width: 20 * mm, threshold: 0.2 }, dac: [], tcg: false } },
  { id: 'straight-sdh', state: { probeKind: 'straight', frequency: 5 * MHz, crystalD: 10 * mm, thickness: 60 * mm, indexX: 100 * mm, reflectors: [{ kind: 'sdh', x: 100 * mm, z: 15 * mm, d: 2 * mm }, { kind: 'sdh', x: 100.5 * mm, z: 35 * mm, d: 2 * mm }], range: 75 * mm, gain: 30, gateA: { start: 10 * mm, width: 10 * mm, threshold: 0.2 }, gateB: { start: 55 * mm, width: 10 * mm, threshold: 0.2 }, dac: [], tcg: false } },
  { id: 'angle-60', state: { ...DEFAULT_STATE } },
  { id: 'angle-45-thick', state: { probeKind: 'angle', nominalAngle: 45 * deg, frequency: 2 * MHz, crystalD: 20 * mm, thickness: 40 * mm, indexX: 50 * mm, reflectors: [{ kind: 'sdh', x: 70 * mm, z: 20 * mm, d: 3 * mm }, { kind: 'sdh', x: 110 * mm, z: 20 * mm, d: 3 * mm }], range: 120 * mm, gain: 24, gateA: { start: 20 * mm, width: 15 * mm, threshold: 0.2 }, gateB: { start: 75 * mm, width: 15 * mm, threshold: 0.2 }, dac: [], tcg: false } },
  // 60° probe with its index point on the R100 centre of the V1 profile: arc echo at 100 mm sound path.
  { id: 'v1-r100', state: { probeKind: 'angle', nominalAngle: 60 * deg, frequency: 4 * MHz, crystalD: 10 * mm, blockId: 'v1-iso2400', indexX: 200 * mm, reflectors: [], range: 125 * mm, gain: 20, legs: 1, gateA: { start: 90 * mm, width: 20 * mm, threshold: 0.2 }, gateB: { start: 110 * mm, width: 10 * mm, threshold: 0.2 }, dac: [], tcg: false } },
];

export interface Derived {
  material: Material;
  cL: number;
  cS: number | null;
  cPart: number;
  wedgeMaterial: Material | null;
  wedgeAngle: number | null;
  wedge: WedgeResult | null;
  beta: number;
  transmission: number;
  transmissionKnown: boolean;
  spread6: number | null;
  spread20: number | null;
  /** Part as simulated: the block's outline overrides the plate thickness and length. */
  block: BlockRecord;
  profile: Profile | null;
  thickness: number;
  blockLength: number;
  /** The user's holes, moved where needed to stay inside the plate. */
  reflectors: Reflector[];
  /** Problems the user must see, as i18n keys. */
  warnings: string[];
  setup: ConventionalSetup | null;
}

const PLATE = BLOCKS.find((b) => b.id === 'plate-generic') as BlockRecord;

/** A hole moved just enough to lie inside a plate of thickness T. */
const inPlate = (r: Reflector, T: number): Reflector => {
  const m = r.kind === 'sdh' ? Math.min(r.d, T) / 2 : 0, z = Math.min(T - m, Math.max(m, r.z));
  return z === r.z ? r : { ...r, z };
};

export function derive(s: UtState): Derived {
  const material = getMaterial(s.materialId);
  const cL = s.cLOverride ?? material.longitudinal_m_s;
  const cS = material.shear_m_s === null ? null : (s.cSOverride ?? material.shear_m_s);
  const warnings: string[] = [];
  const angle = s.probeKind === 'angle';
  const mode = angle ? s.waveMode : 'L';
  if (mode === 'S' && cS === null) warnings.push('ut.warn.noShear');
  const cPart = mode === 'S' && cS !== null ? cS : velocity({ ...material, longitudinal_m_s: cL }, 'L');
  let wedgeMaterial: Material | null = null, wedgeAngle: number | null = null, wedge: WedgeResult | null = null, beta = 0, transmission = 1, transmissionKnown = true;
  if (angle) {
    wedgeMaterial = getMaterial(s.wedgeMaterialId);
    const cW = wedgeMaterial.longitudinal_m_s;
    wedgeAngle = wedgeAngleFor(s.nominalAngle, cW, cPart);
    if (wedgeAngle === null) warnings.push('ut.warn.noWedge');
    else {
      wedge = wedgeOnPart({ angle: wedgeAngle, c: cW, height: s.crystalHeight }, cL, cS);
      beta = s.nominalAngle;
      if (mode === 'S' && wedge.regime === 'mixed') warnings.push('ut.warn.mixed');
      const rw = wedgeMaterial.density_kg_m3, rp = material.density_kg_m3;
      if (rw !== null && rp !== null && cS !== null) {
        const e = fluidSolidEnergy(wedgeAngle, rw, cW, rp, cL, cS);
        transmission = mode === 'S' ? e.TS : e.TL;
        if (transmission < 1e-9) warnings.push('ut.warn.zeroShear');
      } else { transmissionKnown = false; warnings.push('ut.warn.noDensity'); }
    }
  }
  const lambda = cPart / s.frequency;
  const rect = s.crystalShape === 'rect';
  const dEff = wedge && wedgeAngle !== null ? (s.crystalD * Math.cos(beta)) / Math.cos(wedgeAngle) : s.crystalD;
  const spread = (lv: number): number | null => (rect ? beamHalfAngleRect(lv, dEff, lambda) : beamHalfAngle(lv, dEff, lambda));
  const spread6 = spread(-6), spread20 = spread(-20);
  if (material.unverified.length) warnings.push('ut.warn.unverified');
  const block = BLOCKS.find((b) => b.id === s.blockId && b.profile) ?? PLATE;
  const profile = block.id === PLATE.id || !block.profile ? null : block.profile();
  if (block.status === 'partial') warnings.push('ut.warn.blockPartial');
  const thickness = profile ? profile.height : s.thickness, blockLength = profile ? profile.width : s.blockLength;
  const reflectors = profile ? [] : s.reflectors.map((r) => inPlate(r, thickness));
  const ok = !(angle && wedge === null) && !(mode === 'S' && cS === null);
  const setup: ConventionalSetup | null = ok ? {
    frequency: s.frequency, bandwidth: s.bandwidth, crystalD: s.crystalD, cPart, cL, cS, mode, beta,
    wedge: wedge && wedgeAngle !== null && wedgeMaterial ? { path: wedge.wedgePath, c: wedgeMaterial.longitudinal_m_s, angle: wedgeAngle } : null,
    transmission, indexX: s.indexX, thickness,
    attenuationDbPerM: s.attenuation ? attenuationDbPerM(material, s.frequency) : 0,
    reflectors, range: s.range, backwall: true, legs: s.legs,
    ...(rect ? { crystal: { shape: 'rect' as const, a: s.crystalD, b: s.crystalB } } : {}),
    ...(profile ? { profile } : {}),
    ...(s.grain && !profile ? { grain: { seeds: generateGrain(s.seed, 400), level: Math.max(grainLevel(material, s.frequency), 0.02), blockLength } } : {}),
  } : null;
  return { material, cL, cS, cPart, wedgeMaterial, wedgeAngle, wedge, beta, transmission, transmissionKnown, spread6, spread20, block, profile, thickness, blockLength, reflectors, warnings, setup };
}

// ---------- library records → workspace state ----------
export const PROBE_RECORDS = LIBRARY.filter((r) => r.kind === 'contact' || r.kind === 'angle');

/** State changes for a contact or angle probe record. Null fields keep the current values (and are listed by missingFields). */
export function fromRecord(r: LibraryRecord): Partial<UtState> {
  if (r.kind !== 'contact' && r.kind !== 'angle') return {};
  const c = r.crystal, out: Partial<UtState> = { libraryId: r.id, frequency: r.frequency_mhz * MHz };
  if (r.bandwidth_pct !== null) out.bandwidth = r.bandwidth_pct / 100;
  if (c.shape === 'circular') Object.assign(out, { crystalShape: 'circular', crystalD: c.diameter_mm * mm });
  else Object.assign(out, { crystalShape: 'rect', crystalD: c.a_mm * mm, crystalB: c.b_mm * mm });
  if (r.kind === 'contact') out.probeKind = 'straight';
  else {
    Object.assign(out, { probeKind: 'angle', nominalAngle: r.refracted_angle_deg * deg, waveMode: r.mode === 'shear' ? 'S' : 'L' });
    if (r.wedge_material === 'acrylic' || r.wedge_material === 'rexolite') out.wedgeMaterialId = r.wedge_material;
    if (r.crystal_height_mm !== null) out.crystalHeight = r.crystal_height_mm * mm;
  }
  return out;
}

// ---------- setup files ----------
export const SETUP_FORMAT = 'ultrasim-ut-setup';
export const SETUP_VERSION = 1;

/** JSON text of a setup (SI units, as in UtState). */
export function setupToJson(s: UtState): string {
  return JSON.stringify({ format: SETUP_FORMAT, version: SETUP_VERSION, units: 'SI', state: s }, null, 2);
}

/** Allowed numbers (SI) in a setup file; the fields of the page use the same limits. */
export const LIMITS = {
  cL: [1000, 12000], cS: [500, 8000], frequency: [0.5 * MHz, 20 * MHz], crystal: [3 * mm, 40 * mm], bandwidth: [0.2, 1.2], angle: [0, 85 * deg],
  crystalHeight: [2 * mm, 40 * mm], thickness: [2 * mm, 400 * mm], legs: [1, 4], seed: [1, 99999], gain: [0, 110], range: [10 * mm, 1000 * mm],
  gateWidth: [0.5 * mm, 1000 * mm], threshold: [0.01, 1], holeD: [0.5 * mm, 10 * mm],
} as const satisfies Record<string, readonly [number, number]>;

type Check = (v: unknown) => boolean;
// 0.2 % slack: a limit typed in inches is rounded to 0.001 in.
const between = ([lo, hi]: readonly [number, number]): Check => (v) => typeof v === 'number' && v >= lo * 0.998 && v <= hi * 1.002;
const oneOf = (...a: unknown[]): Check => (v) => a.includes(v);
const bool: Check = (v) => typeof v === 'boolean';
const orNull = (c: Check): Check => (v) => v === null || c(v);
const shape = (c: Record<string, Check>): Check => (v) => typeof v === 'object' && v !== null && Object.entries(c).every(([k, f]) => f((v as Record<string, unknown>)[k]));
const listOf = (c: Check): Check => (v) => Array.isArray(v) && v.length <= 100 && v.every(c);
const along = between([0, 2]); // positions and sound paths (m)
const gate = shape({ start: along, width: between(LIMITS.gateWidth), threshold: between(LIMITS.threshold) });

const CHECKS: Record<keyof UtState, Check> = {
  materialId: oneOf(...PART_MATERIALS.map((m) => m.id)), cLOverride: orNull(between(LIMITS.cL)), cSOverride: orNull(between(LIMITS.cS)), attenuation: bool,
  probeKind: oneOf('straight', 'angle'), frequency: between(LIMITS.frequency), crystalD: between(LIMITS.crystal), crystalShape: oneOf('circular', 'rect'),
  crystalB: between(LIMITS.crystal), libraryId: orNull(oneOf(...LIBRARY.map((r) => r.id))), blockId: oneOf(...BLOCKS.map((b) => b.id)), bandwidth: between(LIMITS.bandwidth),
  wedgeMaterialId: oneOf('acrylic', 'rexolite'), nominalAngle: between(LIMITS.angle), waveMode: oneOf('S', 'L'), crystalHeight: between(LIMITS.crystalHeight),
  thickness: between(LIMITS.thickness), blockLength: between([0.01, 2]), indexX: along,
  reflectors: listOf(shape({ kind: oneOf('sdh', 'fbh'), x: along, z: along, d: between(LIMITS.holeD) })),
  legs: between(LIMITS.legs), grain: bool, seed: between(LIMITS.seed), gain: between(LIMITS.gain), range: between(LIMITS.range), rf: bool,
  gateA: gate, gateB: gate, gateMode: oneOf('peak', 'flank'), dac: listOf(shape({ s: along, amp: between([1e-12, 1e6]) })), tcg: bool,
};

/**
 * Parse a setup file. Unknown keys are dropped and missing ones take the defaults. Throws on a foreign file or on any
 * value the app cannot use, so the user never gets a set-up that silently differs from the file.
 */
export function setupFromJson(text: string): UtState {
  const o = JSON.parse(text) as { format?: unknown; version?: unknown; state?: Record<string, unknown> };
  if (o.format !== SETUP_FORMAT || typeof o.version !== 'number' || o.version > SETUP_VERSION || typeof o.state !== 'object' || o.state === null) throw new Error('not a setup');
  const out: Record<string, unknown> = { ...DEFAULT_STATE };
  for (const [k, ok] of Object.entries(CHECKS)) {
    const v = o.state[k];
    if (v === undefined) continue;
    if (!ok(v)) throw new Error(`bad value: ${k}`);
    out[k] = v;
  }
  const s = out as unknown as UtState;
  return { ...s, dac: sortDac(s.dac) };
}

/** Fold a point at sound path s along direction φ from the index point into the plate. */
export function foldPoint(xi: number, phi: number, s: number, T: number): { x: number; z: number } {
  const x = xi + s * Math.sin(phi), raw = s * Math.cos(phi);
  const k = Math.floor(raw / T);
  return { x, z: k % 2 === 0 ? raw - k * T : (k + 1) * T - raw };
}
