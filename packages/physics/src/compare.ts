import { frameOn, usesElements, withKind, type Group, type Project } from '@ultrasim/core';
import { planGroup } from './beams.ts';
import { beamWidth, coverageOf } from './coverage.ts';
import { tfmMaps } from './tfmJob.ts';

/** The compared techniques, by their name in the project. FMC is 'tfm'; the angles spread over the array are 'compound'. */
const COMPARED = ['tfm', 'linear', 'sector', 'compound'] as const;
export type TechniqueName = (typeof COMPARED)[number];

/** null: it has no meaning for this technique, or it cannot be worked out. */
export interface TechniqueResult {
  technique: TechniqueName;
  /** Beams of all groups. FMC has none. */
  beams: number | null;
  /** Share of the weld that the beams sweep, per cent (decision 45). FMC: null (decision 81). */
  coverage: number | null;
  /**
   * Smallest width at -6 dB, metres. Beams: across the beam at its focus, null without a focus in the part. FMC: the
   * smallest spot in the frame, along x. Two different estimates.
   */
  focalSize: number | null;
  /** Times the probe fires at one place along the weld: once for each beam, or for each element with FMC. */
  firings: number | null;
}

/**
 * The same project with each technique in turn. Groups that steer no elements (conventional, pairs, tandem) are left
 * out. A group that cannot work with a technique makes all its numbers null: a part of the set-up is no comparison.
 * Call it from a Web Worker only: it takes about 9 s for one group of 64 elements and 14 s for two, nearly all of it for
 * the FMC spots.
 */
export function compareTechniques(project: Project): TechniqueResult[] {
  const steered = project.groups.filter((g) => usesElements(g.kind));
  return COMPARED.map((technique) => {
    const groups = steered.map((g): Group =>
      technique === 'tfm' && g.kind !== 'tfm'
        ? { ...withKind(g, technique), ...frameOn(project) }
        : withKind(g, technique),
    );
    const own = { ...project, groups };
    const plans = groups.map((g) => planGroup(own, g));
    const none = { technique, beams: null, coverage: null, focalSize: null, firings: null };
    if (!plans.length || !plans.every((p) => p.stand || p.beams.length)) return none;
    if (technique === 'tfm') {
      const sizes = groups.map((g, i) => {
        // The signals fill in a bandwidth that is not known (decision 58). A size from a guess is left out here.
        if (g.probe?.bandwidth == null) return null;
        const maps = tfmMaps(own, i, { kind: 'hole', diameter: project.signal.hole });
        return typeof maps === 'string' ? null : smallest([...maps.width]);
      });
      const known = sizes.filter((v) => v !== null);
      const focalSize = known.length === sizes.length ? smallest(known) : null;
      return { ...none, focalSize, firings: groups.reduce((n, g) => n + g.active, 0) };
    }
    const beams = plans.reduce((n, p) => n + p.beams.length, 0);
    // A group with one beam is not counted, so the sum would be too low.
    const covered = plans.every((p) => p.beams.length > 1) ? coverageOf(own, plans) : null;
    const sizes = plans.flatMap((p) =>
      p.beams.map((b) =>
        b.focus !== null && b.focus <= b.legs.reduce((s, l) => s + l.length, 0)
          ? (beamWidth(b, b.focus, p.wavelength) ?? NaN)
          : NaN,
      ),
    );
    return {
      technique,
      beams,
      coverage: covered && covered.weld * 100,
      focalSize: smallest(sizes),
      firings: beams,
    };
  });
}

const smallest = (sizes: number[]) => {
  const least = sizes.reduce((m, v) => (v < m ? v : m), Infinity);
  return least < Infinity ? least : null;
};
