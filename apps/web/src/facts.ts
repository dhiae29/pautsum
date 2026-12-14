import { isArray, type Group, type Project } from '@ultrasim/core';
import {
  deadZones,
  ECHO_SPREAD,
  lateralTime,
  lobeOf,
  nearFieldRect,
  nearFieldRound,
  pulseLength,
  crossingDepth,
  refract,
  spread,
  tipTime,
  type GroupPlan,
} from '@ultrasim/physics';

/** A number worked out for the group on the screen. Its words are in the translation file, under explain. */
export interface Fact {
  id: FactId;
  value: number;
  as: As;
  /** The numbers that went in, by the sign they have in the formula. */
  from: [sign: string, value: number, as: As][];
}
/** How a number is shown. */
export type As = 'length' | 'angle' | 'speed' | 'frequency' | 'time' | 'level' | 'ratio' | 'small';
export type FactId =
  | 'wavelength'
  | 'inWedge'
  | 'entry'
  | 'nearField'
  | 'spread'
  | 'lobe'
  | 'crossing'
  | 'lateral'
  | 'backWall'
  | 'near'
  | 'far'
  | 'tandem';

/** Thickness that a pair of probes sees in the middle between them. */
export function wallOf(project: Project): number | null {
  const { part } = project;
  return 'thickness' in part ? part.thickness : null;
}

export function factsOf(project: Project, group: Group, plan: GroupPlan, chosen: number): Fact[] {
  const { probe, wedge, kind } = group;
  const beam = plan.beams[Math.min(chosen, plan.beams.length - 1)];
  const facts: Fact[] = [];
  if (!probe?.frequency || !plan.c) return facts;
  const { c, wavelength } = plan;
  const add = (id: FactId, value: number | null, as: As, ...from: Fact['from']) => {
    if (value !== null && Number.isFinite(value)) facts.push({ id, value, as, from });
  };
  add('wavelength', wavelength, 'small', ['c', c, 'speed'], ['f', probe.frequency, 'frequency']);
  if (beam && wedge?.velocity)
    add(
      'inWedge',
      refract(beam.angle, c, wedge.velocity),
      'angle',
      ['θ', beam.angle, 'angle'],
      ['c', c, 'speed'],
      ['c₁', wedge.velocity, 'speed'],
    );
  if (beam && kind !== 'tandem') add('entry', Math.abs(beam.s), 'length');

  const round = probe.diameter !== null && probe.elements === null;
  const size = round ? probe.diameter : (beam?.size ?? null);
  if (size) {
    const across = probe.elements === null ? (probe.width ?? size) : probe.elevation;
    if (round)
      add(
        'nearField',
        nearFieldRound(size, wavelength),
        'length',
        ['D', size, 'length'],
        ['λ', wavelength, 'small'],
      );
    else if (across)
      add(
        'nearField',
        nearFieldRect(size, across, wavelength),
        'length',
        ['D', Math.max(size, across), 'length'],
        ['λ', wavelength, 'small'],
      );
    const k = round ? ECHO_SPREAD.round : ECHO_SPREAD.line;
    add(
      'spread',
      spread(k, wavelength, size),
      'angle',
      ['K', k, 'ratio'],
      ['λ', wavelength, 'small'],
      ['D', size, 'length'],
    );
  }
  if (beam && isArray(kind) && probe.pitch) {
    const lobe = lobeOf(project, group, beam);
    if (lobe)
      add(
        'lobe',
        lobe.level,
        'level',
        ['λ', wedge?.velocity ? wedge.velocity / probe.frequency : wavelength, 'small'],
        ['p', probe.pitch, 'small'],
        ['φ', lobe.angle, 'angle'],
      );
  }
  if (kind === 'tofd' && beam) {
    const pair = { pcs: group.pcs, c };
    const wall = wallOf(project);
    add(
      'crossing',
      crossingDepth(group.pcs, beam.angle),
      'length',
      ['PCS', group.pcs, 'length'],
      ['θ', beam.angle, 'angle'],
    );
    add('lateral', lateralTime(pair), 'time', ['PCS', group.pcs, 'length'], ['c', c, 'speed']);
    if (wall)
      add(
        'backWall',
        tipTime(pair, wall),
        'time',
        ['PCS', group.pcs, 'length'],
        ['T', wall, 'length'],
        ['c', c, 'speed'],
      );
    if (wall && probe.bandwidth) {
      const pulse = pulseLength(probe.frequency, probe.bandwidth);
      const zones = deadZones(pair, wall, pulse);
      add(
        'near',
        zones.near,
        'length',
        ['tₚ', pulse, 'time'],
        ['PCS', group.pcs, 'length'],
        ['c', c, 'speed'],
      );
      add('far', wall - zones.far, 'length', ['tₚ', pulse, 'time'], ['T', wall, 'length'], ['c', c, 'speed']);
    }
  }
  const [a, b] = plan.beams;
  if (kind === 'tandem' && a && b)
    add('tandem', Math.abs(a.s - b.s), 'length', ['θ', a.angle, 'angle'], ['d', group.depth, 'length']);
  return facts;
}
