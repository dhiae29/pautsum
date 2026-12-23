import {
  fromTemplate,
  newFlaw,
  readProject,
  writeProject,
  type Flaw,
  type FlawKind,
  type Group,
} from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import { groupSignals, mapsWall, placesOf, planGroup, scansOf, screenOf, wallNumbers } from '../src/index.ts';

vi.setConfig({ testTimeout: 60_000 });

/** The wall map of the template with one flaw, or none: 10 mm pipe wall, scan along and across. */
function map(kind: FlawKind | null, values: Partial<Flaw> = {}) {
  const p = fromTemplate('corrosion', 'T');
  const project = { ...p, flaws: kind ? [{ ...newFlaw(p, kind, 'A'), ...values }] : [] };
  const group = project.groups[0] as Group;
  const plan = planGroup(project, group);
  const signals = groupSignals(project, 0);
  if (typeof signals === 'string') throw new Error(signals);
  const places = placesOf(project);
  const { wall } = scansOf(screenOf(project, group, signals), group, plan, places, 40);
  if (!wall) throw new Error('no map');
  const at = (x: number, y: number) => {
    const beam = plan.beams.reduce(
      (best, b, i) => (Math.abs(b.entry[0] - x) < Math.abs((plan.beams[best]?.entry[0] ?? 9) - x) ? i : best),
      0,
    );
    const place = Math.round(y / project.signal.step + (places - 1) / 2);
    return { wall: wall[place * signals.beams + beam] as number, x: plan.beams[beam]?.entry[0] ?? 0 };
  };
  return { wall, at, plan, group, beams: signals.beams };
}
const mm = (v: number) => v / 1000;

it('an even wall reads 10 mm everywhere, within 0.1 mm', () => {
  const { wall, plan, group } = map(null);
  expect(mapsWall(group, plan)).toBe(true);
  for (const v of wall) expect(Math.abs(v - 0.01)).toBeLessThan(0.1e-3);
});

it.each([1, 2, 3, 5])('a corroded area %s mm deep leaves the rest of the wall, within 0.1 mm', (deep) => {
  const { wall, beams, at } = map('corrosion', { x: 0, width: mm(40), height: mm(deep), length: mm(40) });
  const { least } = wallNumbers(wall, beams, 0);
  expect(Math.abs((least?.wall ?? 0) - (0.01 - mm(deep)))).toBeLessThan(0.1e-3);
  // Beside it along the pipe the wall is whole.
  expect(Math.abs(at(0, mm(40)).wall - 0.01)).toBeLessThan(0.1e-3);
});

it('a lamination and stepwise cracks read as a thin wall at their depth', () => {
  const flat = map('lamination', { x: 0, z: mm(4), width: mm(20), length: mm(30) });
  expect(Math.abs(flat.at(0, 0).wall - mm(4))).toBeLessThan(0.1e-3);
  const steps = map('hic', { x: 0, z: mm(5), width: mm(32), height: mm(3), count: 4, length: mm(30) });
  const depths = [-12, -4, 4, 12].map((x) => steps.at(mm(x), 0).wall).sort((a, b) => a - b);
  [3.5, 4.5, 5.5, 6.5].forEach((z, i) => expect(Math.abs((depths[i] ?? 0) - mm(z))).toBeLessThan(0.1e-3));
});

it('numbers of a map by hand', () => {
  const wall = Float32Array.of(0.01, 0.008, NaN, 0.006);
  expect(wallNumbers(wall, 2, 0.009)).toMatchObject({
    least: { beam: 1, place: 1 },
    under: expect.closeTo(2 / 3, 9),
    silent: 0.25,
  });
});

it('a file without the limit opens', () => {
  const text = writeProject(fromTemplate('corrosion', 'T')).replace(/\s*"wallLimit": 0,/, '');
  expect(text).not.toContain('wallLimit');
  expect(readProject(text)).toEqual({ ok: true, project: fromTemplate('corrosion', 'T') });
});
