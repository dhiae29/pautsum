import { fromTemplate, newFlaw, sectionOf, type Flaw, type Group, type Project } from '@ultrasim/core';
import { describe, expect, it, vi } from 'vitest';
import {
  addFlaws,
  arrayOf,
  emptyElements,
  pairAt,
  planGroup,
  reflectorsOf,
  stationsOf,
  type Beam,
} from '../src/index.ts';
import { earsOf, emptyTrace, envelope, flawEchoes } from '../src/signals/echo.ts';

vi.setConfig({ testTimeout: 120_000 });

/** A 60 degree beam of 16 elements, and the same elements as a TFM group. A hole lies on the beam. */
function setUp(path: number, own: Partial<Flaw> | null = null) {
  const p = fromTemplate('plate', 'T');
  const g = p.groups[0] as Group;
  const ut: Group = { ...g, kind: 'sector', first: 20, active: 16, angleFrom: 60, angleTo: 60 };
  const tfm: Group = { ...g, kind: 'tfm', first: 20, active: 16 };
  const beam = planGroup({ ...p, groups: [ut] }, ut).beams[0] as Beam;
  const { a, b } = beam.legs[0] as Beam['legs'][number];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const hole = { ...newFlaw(p, 'hole', '1'), diameter: 2e-3, ...own };
  const at = (path + (own ? 0 : hole.diameter / 2)) / l;
  hole.x = a[0] + (b[0] - a[0]) * at;
  hole.z = a[1] + (b[1] - a[1]) * at;
  const using = (group: Group): Project => ({ ...p, groups: [group], flaws: [hole] });
  return { ut: using(ut), tfm: using(tfm) };
}

describe('element data', () => {
  // A crack square to the beam: at 60 degrees it lies at 120 degrees to the surface.
  const crack = { kind: 'crack', angle: 120, height: 3e-3, length: 10e-3 } as const;
  it.each([
    ['hole', null],
    ['smooth crack', crack],
    ['rough crack', { ...crack, roughness: 0.1e-3 }],
  ])('summed with the delays of a beam, gives the echo of that beam: %s', (_, own) => {
    const { ut, tfm } = setUp(25e-3, own);
    const group = ut.groups[0] as Group;
    const made = stationsOf(ut, group, planGroup(ut, group));
    if (typeof made === 'string') throw new Error(made);
    const { tx, rx, shots, zero } = made.stations[0] as (typeof made.stations)[number];
    const shot = shots[0] as (typeof shots)[number];
    const c = ut.material.cT as number;
    const start = (zero[0] as number) + (2 * 25e-3) / c - 3e-6;
    const trace = emptyTrace(made.pulse, start, 6e-6);
    const shape = reflectorsOf(sectionOf(ut), ut.flaws[0] as Flaw);
    if (!shape) throw new Error('no shape');
    flawEchoes(earsOf(tx, rx, 'T', 1, made.pulse), [shot], [trace], shape.parts, shape.half, new Map());

    const array = arrayOf(tfm, 0);
    if (typeof array === 'string') throw new Error(array);
    const { f0 } = made.pulse;
    const data = emptyElements(16, f0, start - 6e-6, start + 6e-6);
    // Only T on the direct way, as the beam.
    addFlaws(data, array, tfm, [1]);
    const d = Array.from({ length: 16 }, (_, i) => shot.tx.delays[19 + i] as number);
    const beam = trace.re.map((_, k) => {
      const t = trace.start + k * trace.dt;
      let [x, y] = [0, 0];
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 16; j++) {
          const late = (d[i] as number) + (d[j] as number);
          const s = (t - late - data.start) / data.dt;
          const m = Math.floor(s);
          const o = 2 * data.samples * pairAt(16, Math.min(i, j), Math.max(i, j));
          const at = (q: number) =>
            (data.values[o + 2 * m + q] as number) * (m + 1 - s) +
            (data.values[o + 2 * m + 2 + q] as number) * (s - m);
          const turn = 2 * Math.PI * f0 * late;
          x += at(0) * Math.cos(turn) - at(1) * Math.sin(turn);
          y += at(0) * Math.sin(turn) + at(1) * Math.cos(turn);
        }
      return Math.hypot(x, y);
    });
    const want = envelope(trace);
    const top = (v: ArrayLike<number>) =>
      Array.from(v).reduce((b, x, i, all) => (x > (all[b] as number) ? i : b), 0);
    expect(Math.abs((beam[top(beam)] as number) / (want[top(want)] as number) - 1)).toBeLessThan(0.03);
    expect(Math.abs(top(beam) - top(want))).toBeLessThanOrEqual(1);
  });
});
