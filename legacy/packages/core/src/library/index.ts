// Probe and wedge library (ROADMAP.md 5): schema, generic builders and the CI checker.
// Units in records follow datasheets (MHz, mm, degrees) so contributors can type them directly;
// convert to SI with the helpers below at the point of use.
import data from './library.json';
import { MATERIALS } from '../materials/index.ts';

export type LibraryStatus = 'generic' | 'seed' | 'needs-geometry' | 'manufacturer-supplied' | 'verified';
export type Crystal = { shape: 'circular'; diameter_mm: number } | { shape: 'rect'; a_mm: number; b_mm: number };

interface Base {
  id: string;
  manufacturer: string | null;
  name: string;
  source: string;
  checked: string;
  status: LibraryStatus;
}
export interface ContactProbe extends Base { kind: 'contact'; frequency_mhz: number; bandwidth_pct: number | null; crystal: Crystal }
export interface AngleProbe extends Base {
  kind: 'angle'; frequency_mhz: number; bandwidth_pct: number | null; crystal: Crystal;
  refracted_angle_deg: number; mode: 'shear' | 'longitudinal'; reference_material: string; wedge_material: string | null; crystal_height_mm: number | null;
}
export interface PaLinearProbe extends Base {
  kind: 'pa-linear'; frequency_mhz: number; bandwidth_pct: number | null; elements: number; pitch_mm: number;
  active_aperture_mm: number | null; elevation_mm: number | null; element_width_mm: number | null; case: string | null;
}
export interface WedgeRecord extends Base {
  kind: 'wedge'; fits_case: string | null; mode: 'shear' | 'longitudinal'; refracted_angle_deg: number | null; reference_material: string | null;
  scan: string | null; wedge_material: string | null; wedge_angle_deg: number | null; exit_point_mm: number | null; first_element_height_mm: number | null;
}
export type LibraryRecord = ContactProbe | AngleProbe | PaLinearProbe | WedgeRecord;

export const LIBRARY: readonly LibraryRecord[] = data.records as LibraryRecord[];

/** Fields that are null in a record (shown in the UI as "missing, type the value"). */
export function missingFields(r: LibraryRecord): string[] {
  return Object.entries(r).filter(([, v]) => v === null).map(([k]) => k).filter((k) => k !== 'manufacturer');
}

// ---------- generic builders (layer 1 of ROADMAP.md 5) ----------
const today = (): string => new Date().toISOString().slice(0, 10);
const gen = { manufacturer: null, source: 'generic (UltraSim parametric builder)', status: 'generic' as const };

export function genericContact(o: { frequency_mhz: number; crystal: Crystal; bandwidth_pct?: number }): ContactProbe {
  const size = o.crystal.shape === 'circular' ? `Ø${o.crystal.diameter_mm} mm` : `${o.crystal.a_mm} × ${o.crystal.b_mm} mm`;
  return { ...gen, id: `generic-straight-${o.frequency_mhz}MHz-${size.replace(/\W+/g, '')}`, kind: 'contact', name: `Generic straight beam ${o.frequency_mhz} MHz ${size}`, frequency_mhz: o.frequency_mhz, bandwidth_pct: o.bandwidth_pct ?? 60, crystal: o.crystal, checked: today() };
}

export function genericAngle(o: { frequency_mhz: number; crystal: Crystal; refracted_angle_deg: number; mode?: 'shear' | 'longitudinal'; wedge_material?: string; crystal_height_mm?: number; bandwidth_pct?: number }): AngleProbe {
  const m = o.mode ?? 'shear';
  return { ...gen, id: `generic-angle-${o.frequency_mhz}MHz-${m[0]?.toUpperCase()}${o.refracted_angle_deg}`, kind: 'angle', name: `Generic angle beam ${o.frequency_mhz} MHz, ${o.refracted_angle_deg}° ${m}`, frequency_mhz: o.frequency_mhz, bandwidth_pct: o.bandwidth_pct ?? 60, crystal: o.crystal, refracted_angle_deg: o.refracted_angle_deg, mode: m, reference_material: 'carbon-steel', wedge_material: o.wedge_material ?? 'acrylic', crystal_height_mm: o.crystal_height_mm ?? 10, checked: today() };
}

export function genericPaLinear(o: { frequency_mhz: number; elements: number; pitch_mm: number; element_width_mm?: number; elevation_mm?: number }): PaLinearProbe {
  const w = o.element_width_mm ?? o.pitch_mm * 0.9;
  return { ...gen, id: `generic-pa-${o.frequency_mhz}L${o.elements}-p${o.pitch_mm}`, kind: 'pa-linear', name: `Generic linear array ${o.frequency_mhz} MHz, ${o.elements} × ${o.pitch_mm} mm`, frequency_mhz: o.frequency_mhz, bandwidth_pct: 60, elements: o.elements, pitch_mm: o.pitch_mm, element_width_mm: w, active_aperture_mm: (o.elements - 1) * o.pitch_mm + w, elevation_mm: o.elevation_mm ?? 10, case: null, checked: today() };
}

// ---------- checker (ROADMAP.md 5, "Validation script (runs in CI)") ----------
export interface Issue { id: string; level: 'error' | 'warning'; message: string }

const isDate = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const inRange = (v: number | null, lo: number, hi: number): boolean => v === null || (v >= lo && v <= hi);

export function checkLibrary(records: readonly LibraryRecord[]): Issue[] {
  const out: Issue[] = [];
  const err = (id: string, message: string): void => { out.push({ id, level: 'error', message }); };
  const warn = (id: string, message: string): void => { out.push({ id, level: 'warning', message }); };
  const ids = new Set<string>(), names = new Set<string>();
  const cases = new Set(records.filter((r): r is PaLinearProbe => r.kind === 'pa-linear').map((r) => r.case).filter((c): c is string => !!c));
  const matIds = new Set(MATERIALS.map((m) => m.id));
  for (const r of records) {
    if (!r.id || ids.has(r.id)) err(r.id, 'missing or duplicate id');
    ids.add(r.id);
    if (r.manufacturer) { const key = `${r.manufacturer}|${r.name}`.toLowerCase(); if (names.has(key)) err(r.id, 'duplicate manufacturer and part number'); names.add(key); }
    if (!r.source) err(r.id, 'no source');
    if (r.status !== 'generic' && !/^https?:\/\//.test(r.source)) err(r.id, 'source must be a URL');
    if (!isDate(r.checked)) err(r.id, 'checked date must be YYYY-MM-DD');
    if (r.kind !== 'wedge' && !inRange(r.frequency_mhz, 0.1, 50)) err(r.id, 'frequency outside 0.1–50 MHz');
    if (r.kind === 'contact' || r.kind === 'angle') {
      const c = r.crystal;
      if (c.shape === 'circular' ? !inRange(c.diameter_mm, 1, 60) : !inRange(c.a_mm, 1, 60) || !inRange(c.b_mm, 1, 60)) err(r.id, 'crystal size outside 1–60 mm');
    }
    if (r.kind === 'angle') {
      if (!inRange(r.refracted_angle_deg, 0, 89)) err(r.id, 'refracted angle outside 0–89°');
      if (r.wedge_material && !matIds.has(r.wedge_material)) err(r.id, `unknown wedge material ${r.wedge_material}`);
      if (!matIds.has(r.reference_material)) err(r.id, `unknown reference material ${r.reference_material}`);
    }
    if (r.kind === 'pa-linear') {
      if (!Number.isInteger(r.elements) || r.elements < 1 || r.elements > 1024) err(r.id, 'element count outside 1–1024');
      if (!inRange(r.pitch_mm, 0.05, 10)) err(r.id, 'pitch outside 0.05–10 mm');
      if (r.element_width_mm !== null && r.element_width_mm > r.pitch_mm) err(r.id, 'element width larger than pitch');
      if (r.active_aperture_mm !== null) {
        const w = r.element_width_mm ?? r.pitch_mm, expect = (r.elements - 1) * r.pitch_mm + w;
        if (Math.abs(r.active_aperture_mm - expect) > Math.max(0.5, 0.03 * expect)) warn(r.id, `active aperture ${r.active_aperture_mm} mm differs from (n − 1)·p + w = ${expect.toFixed(2)} mm`);
      }
    }
    if (r.kind === 'wedge') {
      if (r.fits_case && !cases.has(r.fits_case)) err(r.id, `fits case ${r.fits_case}, which no probe in the library uses`);
      if (r.wedge_material && !matIds.has(r.wedge_material)) err(r.id, `unknown wedge material ${r.wedge_material}`);
      if (!inRange(r.refracted_angle_deg, 0, 89) || !inRange(r.wedge_angle_deg, 0, 80)) err(r.id, 'angle out of range');
      // Pitch below one wavelength in the wedge (warning only: AUDIT.md section 6 shows real probes break it).
      const wm = MATERIALS.find((m) => m.id === r.wedge_material);
      for (const pr of records) if (pr.kind === 'pa-linear' && pr.case === r.fits_case && wm) {
        const lam = wm.longitudinal_m_s / (pr.frequency_mhz * 1e3);
        if (pr.pitch_mm >= lam) warn(r.id, `pitch ${pr.pitch_mm} mm of ${pr.id} is not below the wedge wavelength ${lam.toFixed(3)} mm`);
      }
    }
    const miss = missingFields(r);
    if (miss.length) warn(r.id, `missing values: ${miss.join(', ')}`);
  }
  return out;
}
