import {
  looksAlong,
  flawShape,
  flawSize,
  isArray,
  sectionOf,
  type Group,
  type Project,
} from '@ultrasim/core';
import { skewOf, steerOf, type Beam, type GroupPlan, type Trouble } from './beams.ts';
import { keptShare, speedsAt } from '../trace.ts';
import { DEG, gratingLobe, refract } from '../waves.ts';

/** Something a person should know about the beams of one group. */
export type Note = { group: number } & (
  | Trouble
  /** Strongest grating lobe: its angle in the wedge, or in the part without one, and its level against the beam. */
  | { code: 'lobe'; angle: number; level: number }
  /** At a wall this much of the energy stays the same wave, at least. */
  | { code: 'modeChange'; angle: number; share: number }
  /** The probe or the wedge of the group has values the user typed over those of its source. */
  | { code: 'typedValues'; count: number }
);

/** Something a person should know about one flaw. */
export type FlawNote = { flaw: number } & (
  | { code: 'flawOutside' }
  /** A crack across the weld gives no echo to a beam that looks across the weld too. */
  | { code: 'flawFlatOn' }
  /** The echo of a face is worked out as that of a large face. Below this size it is only a rough guess. */
  | { code: 'flawSmall'; least: number }
);

/** Weld beads and bevels turn a beam anyway. Only the walls count. */
const WALLS = ['scan', 'back', 'bore'];
/** A lobe weaker than this gives no warning, dB. Our choice. A short pulse makes it weaker than worked out here. */
const QUIET = -15;

/**
 * Grating lobe of one beam, with its level for sending and receiving. One element sends less to the side:
 * sin(x) / x with x = pi w sin(angle) / wavelength (PHYSICS.md 4.1 and 5.1).
 */
export function lobeOf(project: Project, group: Group, beam: Beam): { angle: number; level: number } | null {
  const { probe, wedge } = group;
  if (!isArray(group.kind) || !probe?.pitch || !probe.frequency) return null;
  const c = (group.wave === 'L' ? project.material.cL : project.material.cT) ?? 0;
  const c1 = wedge?.velocity ?? c;
  const row = wedge?.angle ?? 0;
  const steer = (wedge ? (refract(beam.angle, c, c1) ?? 0) : beam.angle) - row;
  const wavelength = c1 / probe.frequency;
  const found = gratingLobe(steer, wavelength, probe.pitch);
  if (found === null) return null;
  const element = probe.pitch - (probe.gap ?? 0);
  const one = (angle: number) => {
    const x = (Math.PI * element * Math.sin(angle * DEG)) / wavelength;
    return Math.abs(x) < 1e-9 ? 1 : Math.abs(Math.sin(x) / x);
  };
  return { angle: row + found, level: 40 * Math.log10(Math.max(1e-6, one(found) / one(steer))) };
}

export function review(project: Project, plans: readonly GroupPlan[]): Note[] {
  const notes: Note[] = [];
  const { cL, cT } = project.material;
  plans.forEach((plan, index) => {
    const group = project.groups[index] as Group;
    for (const t of plan.trouble) notes.push({ group: index, ...t });
    const count = (group.probe?.typed.length ?? 0) + (group.wedge?.typed.length ?? 0);
    if (count > 0) notes.push({ group: index, code: 'typedValues', count });
    const lobes = plan.beams.flatMap((b) => lobeOf(project, group, b) ?? []);
    const worst = lobes.reduce<(typeof lobes)[number] | null>(
      (a, b) => (a && a.level >= b.level ? a : b),
      null,
    );
    if (worst && worst.level > QUIET) notes.push({ group: index, code: 'lobe', ...worst });
    if (!cL || !cT) return;
    let least: { angle: number; share: number } | null = null;
    for (const { legs } of plan.beams)
      for (const leg of legs.slice(0, -1)) {
        if (!WALLS.includes(leg.end)) continue;
        const at = speedsAt(project, leg);
        const share = keptShare(plan.wave, leg.angle, at.cL ?? cL, at.cT ?? cT);
        if (!least || share < least.share) least = { angle: leg.angle, share };
      }
    if (least && least.share < 0.5) notes.push({ group: index, code: 'modeChange', ...least });
  });
  return notes;
}

/** Flaws that the sound cannot find, or whose echo is only a rough guess. */
export function reviewFlaws(project: Project): FlawNote[] {
  const section = sectionOf(project);
  const { cL, cT } = project.material;
  // Half the size of the flaw must be longer than the wavelength times this: k a over 3 for L and over 10 for T.
  // A simple rule of ours: the limits where the model was compared with exact answers (PHYSICS.md, the choice at the end of section 6).
  const least = Math.max(
    0,
    ...project.groups.map(({ wave, probe }) =>
      probe?.frequency ? (wave === 'L' ? 3 * (cL ?? 0) : 10 * (cT ?? 0)) / (Math.PI * probe.frequency) : 0,
    ),
  );
  return project.flaws.flatMap((flaw, i): FlawNote[] => {
    if (!flawShape(section, flaw)) return [{ flaw: i, code: 'flawOutside' }];
    const meets = (g: Group) => looksAlong(project, g) || skewOf(g) !== 0 || steerOf(g) !== 0;
    if (flaw.kind === 'transverse' && !project.groups.some(meets)) return [{ flaw: i, code: 'flawFlatOn' }];
    // The hole has an exact answer for every size.
    return !['hole', 'porosity', 'poreLine'].includes(flaw.kind) && flawSize(flaw) < least
      ? [{ flaw: i, code: 'flawSmall', least }]
      : [];
  });
}
