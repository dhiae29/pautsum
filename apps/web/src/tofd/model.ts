// TOFD workspace state and the derived set-up. Everything SI; display conversion happens in the views.
import {
  getMaterial, wedgeAngleFor, wedgeOnPart, optimalPcs, tofdGeometry, deadZones, depthFromTime, pointTime, depthPerTime,
  attenuationDbPerM, grainLevel, generateGrain, type TofdSetup, type TofdGeometry, type DeadZones, type Flaw, type Material,
  mm, MHz, deg,
} from '@ultrasim/core';
import type { TofdRequest } from '../workers/tofd.worker.ts';

export interface TofdState {
  materialId: string;
  thickness: number;
  /** Scan length along the weld (D-scan width). */
  scanLength: number;
  frequency: number;
  crystalD: number;
  bandwidth: number;
  /** Refracted longitudinal angle in the part (rad). */
  angle: number;
  wedgeMaterialId: 'acrylic' | 'rexolite';
  crystalHeight: number;
  /** null = beams cross at 2T/3. */
  pcs: number | null;
  /** x is the offset from the centre of the probe pair. */
  flaws: Flaw[];
  /** Scan position of the A-scan (m). */
  y: number;
  gain: number;
  attenuation: boolean;
  grain: boolean;
  seed: number;
  phaseMarks: boolean;
  /** Cursor on the D-scan: scan position and instrument time. */
  cursor: { y: number; t: number } | null;
}

export const SCAN_STEP = 0.5 * mm;

export const DEFAULT_TOFD: TofdState = {
  materialId: 'carbon-steel', thickness: 25 * mm, scanLength: 120 * mm,
  frequency: 5 * MHz, crystalD: 6 * mm, bandwidth: 0.6, angle: 60 * deg, wedgeMaterialId: 'acrylic', crystalHeight: 8 * mm,
  pcs: null,
  flaws: [
    { kind: 'crack', x: 0, z: 13 * mm, size: 5 * mm, y0: 25 * mm, y1: 60 * mm },
    { kind: 'pore', x: 0, z: 17 * mm, size: 1.5 * mm, y0: 90 * mm, y1: 90 * mm },
  ],
  y: 40 * mm, gain: 0, attenuation: true, grain: false, seed: 7, phaseMarks: true, cursor: null,
};

export interface TofdDerived {
  material: Material;
  cL: number;
  cS: number;
  wedgeAngle: number | null;
  /** Two-way wedge delay (s). */
  t0: number;
  dEff: number;
  pcs: number;
  /** Depth where the beam axes cross. */
  crossDepth: number;
  setup: TofdSetup;
  geometry: TofdGeometry;
  dz: DeadZones;
  ys: number[];
  /** The user's flaws, moved up where needed to stay inside the wall. */
  flaws: Flaw[];
  warnings: string[];
  request: TofdRequest | null;
}

export function deriveTofd(s: TofdState): TofdDerived {
  const material = getMaterial(s.materialId), cL = material.longitudinal_m_s, cS = material.shear_m_s ?? cL / 2;
  const warnings: string[] = [];
  const wm = getMaterial(s.wedgeMaterialId), cW = wm.longitudinal_m_s;
  const wedgeAngle = wedgeAngleFor(s.angle, cW, cL);
  let t0 = 0, dEff = s.crystalD;
  if (wedgeAngle === null) warnings.push('tofd.warn.noWedge');
  else {
    const w = wedgeOnPart({ angle: wedgeAngle, c: cW, height: s.crystalHeight }, cL, material.shear_m_s);
    t0 = (2 * w.wedgePath) / cW; // transmitter wedge + receiver wedge
    dEff = (s.crystalD * Math.cos(s.angle)) / Math.cos(wedgeAngle);
  }
  if (material.shear_m_s === null) warnings.push('tofd.warn.noShear');
  const pcs = s.pcs ?? optimalPcs(s.thickness, s.angle), crossDepth = pcs / 2 / Math.tan(s.angle);
  if (crossDepth > s.thickness) warnings.push('tofd.warn.crossBelow');
  const setup: TofdSetup = { pcs, xc: 0, thickness: s.thickness, cL, cS, angle: s.angle, frequency: s.frequency, t0, bandwidth: s.bandwidth, dEff };
  const geometry = tofdGeometry(setup), dz = deadZones(setup);
  const n = Math.round(s.scanLength / SCAN_STEP) + 1, ys = Array.from({ length: n }, (_, i) => i * SCAN_STEP);
  const zMax = s.thickness - 0.5 * mm, flaws = s.flaws.map((f) => (f.z > zMax ? { ...f, z: zMax } : f));
  // Same grain density whatever the probe separation and scan length.
  const seeds = Math.round(400 * (pcs / 0.2) * (s.scanLength / 0.1));
  const request: TofdRequest | null = wedgeAngle === null ? null : {
    setup, flaws, ys, scanLength: s.scanLength,
    grain: s.grain ? generateGrain(s.seed, seeds) : [], grainLevel: s.grain ? Math.max(grainLevel(material, s.frequency), 0.02) : 0,
    attenuationDbPerM: s.attenuation ? attenuationDbPerM(material, s.frequency) : 0,
  };
  return { material, cL, cS, wedgeAngle, t0, dEff, pcs, crossDepth, setup, geometry, dz, ys, flaws, warnings, request };
}

export interface FlawReading {
  /** True depth of the upper tip (crack), upper edge (side-drilled hole) or centre (pore). */
  trueTop: number;
  /** Depth from the arrival time at the flaw's nearest scan position, assuming it sits on the pair centre. */
  measuredTop: number;
  trueBottom: number | null;
  measuredBottom: number | null;
  /** Its signal falls in the lateral-wave or back-wall dead zone (judged on the depth read from time, as the pair sees it). */
  hidden: boolean;
}

/** What an inspector would read for each flaw: depth from time, and the error from an off-centre flaw. */
export function readFlaw(fl: Flaw, d: TofdDerived): FlawReading {
  const G = d.geometry, T = d.setup.thickness;
  const m = (z: number): number => depthFromTime(pointTime(fl.x, z, 0, G, d.cL, d.t0), G.S, d.cL, d.t0);
  const crack = fl.kind === 'crack', bottom = crack ? Math.min(fl.z + fl.size, T) : null;
  const top = fl.kind === 'sdh' ? Math.max(0, fl.z - fl.size / 2) : fl.z;
  // Written so that NaN (a surface-breaking tip arriving with the lateral wave) counts as hidden.
  const hidden = !(m(top) >= d.dz.lateral && m(bottom ?? top) <= T - d.dz.backwall);
  return { trueTop: top, measuredTop: crack && top < 0.05 * mm ? NaN : m(top), trueBottom: bottom, measuredBottom: bottom !== null && bottom < T - 0.05 * mm ? m(bottom) : null, hidden };
}

/** Depth step for one sample at depth d. */
export const sampleDepthStep = (d: TofdDerived, depth: number): number => depthPerTime(depth, d.geometry.S, d.cL, 1 / (20 * d.setup.frequency));
