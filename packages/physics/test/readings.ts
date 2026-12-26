import { fromTemplate, type Group, type Probe, type Project, type Wedge } from '@ultrasim/core';
import { holesOn, planGroup } from '../src/index.ts';

/** One evening on a block with one probe. Metres, m/s, degrees, dB. Filled in from docs/OWNER_READINGS.md. */
export interface Readings {
  name: string;
  date: string;
  probe: Partial<Probe>;
  wedge: Partial<Wedge>;
  /** Active elements, focus and range of angles. The gain, TCG and focus stay the same for all rows. */
  group: Partial<Group>;
  /** Measured speed of the wave in the block. */
  speed: number;
  /** `depth`: from the surface to the middle of the hole. `gain`: what brings its echo to 80 %. */
  rows: { angle: number; depth: number; diameter: number; gain: number }[];
}

export function jobOf({ probe, wedge, group, speed }: Omit<Readings, 'rows'>): Project {
  const p = fromTemplate('plate', 'Readings');
  const own = p.groups[0] as Group;
  const g = {
    ...own,
    ...group,
    probe: { ...own.probe, ...probe },
    wedge: { ...own.wedge, ...wedge },
  } as Group;
  const speeds = g.wave === 'T' ? { cT: speed } : { cL: speed };
  return { ...p, material: { ...p.material, ...speeds }, groups: [g] };
}

/** The probe is moved until the echo is highest, as on a real block: metres to each side of the middle of the beam. */
const ASIDE = Array.from({ length: 25 }, (_, i) => (i - 12) * 0.5e-3);

/** Gain that brings each hole to the same height, in dB. Only the steps between rows mean something. */
export function gainsOf(project: Project, rows: Omit<Readings['rows'][number], 'gain'>[]): number[] {
  const group = project.groups[0] as Group;
  const plan = planGroup(project, group);
  const gains = Array<number>(rows.length);
  // All holes of one angle at once: the beam is worked out one time.
  for (const angle of new Set(rows.map((r) => r.angle))) {
    const beam = plan.beams.findIndex((b) => Math.abs(b.angle - angle) < 0.51);
    if (beam < 0) throw new Error(`no beam at ${angle} degrees`);
    const mine = rows.flatMap((r, i) => (r.angle === angle ? [{ ...r, i }] : []));
    const holes = mine.flatMap(({ depth, diameter }) => {
      const path = depth / Math.cos((angle * Math.PI) / 180) - diameter / 2;
      return ASIDE.map((aside) => ({ path, radius: diameter / 2, aside }));
    });
    const all = holesOn(project, group, plan.c, holes, beam);
    if (typeof all === 'string') throw new Error(all);
    mine.forEach(({ i }, k) => {
      const heights = (all[beam] as number[]).slice(k * ASIDE.length, (k + 1) * ASIDE.length);
      gains[i] = -20 * Math.log10(Math.max(...heights));
    });
  }
  return gains;
}

/**
 * Read minus worked out, dB, for each row. The app does not know the gain of the instrument, so one number for the
 * whole table, the mean, is taken off. Nothing else is fitted.
 */
export function differences(readings: Readings): number[] {
  const ours = gainsOf(jobOf(readings), readings.rows);
  const raw = readings.rows.map(({ gain }, i) => gain - (ours[i] as number));
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  return raw.map((d) => d - mean);
}
