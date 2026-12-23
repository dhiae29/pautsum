import {
  defaultProject,
  examKinds,
  depthApart,
  heightApart,
  readingsOf,
  type Indication,
  fromTemplate,
  hiddenFlaw,
  LIBRARY,
  placeOfFlaw,
  seeded,
  withPart,
  withWeld,
  type PartKind,
  type Probe,
  type Project,
  type Wedge,
  type WeldKind,
} from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import { ask, autoPlan, missedOf, nextTopic, TOPIC_NAMES } from '../src/index.ts';

vi.setConfig({ testTimeout: 240_000 });
const mm = (v: number) => v / 1000;
const named = (name: string) => LIBRARY.find((e) => e.record.name === name)?.record;

const job = (
  part: PartKind,
  thickness: number,
  weld: WeldKind,
  sides: 'both' | 'before' | 'after' = 'both',
): Project => {
  let p = withPart(defaultProject('T'), part);
  p = { ...p, part: { ...p.part, thickness: mm(thickness) } as Project['part'] };
  p = withWeld(p, weld);
  return { ...p, groups: [], access: { ...p.access, sides } };
};
const JOBS: [string, Project][] = [
  ['plate 10 mm, single V', job('plate', 10, 'single-v')],
  ['plate 20 mm, single V', job('plate', 20, 'single-v')],
  ['plate 30 mm, double V', job('plate', 30, 'double-v')],
  ['plate 16 mm, single bevel', job('plate', 16, 'single-bevel')],
  ['pipe 12 mm, girth weld', job('pipe-girth', 12, 'single-v')],
  ['plate 12 mm, one side only', job('plate', 12, 'single-v', 'before')],
];

it.each(JOBS)('the wizard gives a plan without gaps: %s', (_, project) => {
  const plan = autoPlan(
    project,
    named('Example array 5 MHz 64 elements') as Probe,
    named('Example wedge 55° shear for 64 elements') as Wedge,
  );
  if (!plan) throw new Error('no plan');
  expect(plan.open).toBe(0);
  expect(missedOf({ ...project, groups: plan.groups }, plan.coverage)).toEqual([]);
  expect(plan.groups.every((g) => project.access.sides === 'both' || g.side === project.access.sides)).toBe(
    true,
  );
});

it('a hidden flaw lies in the metal, inside the scan, and one in six exams hides nothing', () => {
  const weld = fromTemplate('plate', 'T');
  const wall = fromTemplate('corrosion', 'T');
  for (const project of [weld, wall]) {
    const random = seeded(3);
    let none = 0;
    const kinds = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const flaw = hiddenFlaw(project, random);
      if (!flaw) {
        none++;
        continue;
      }
      kinds.add(flaw.kind);
      expect(placeOfFlaw(project, flaw)).not.toBeNull();
      expect(Math.abs(flaw.y) + flaw.length / 2).toBeLessThanOrEqual(project.signal.length / 2);
    }
    expect(none / 300).toBeGreaterThan(0.1);
    expect(none / 300).toBeLessThan(0.25);
    expect([...kinds].sort()).toEqual([...examKinds(project)].sort());
  }
});

it('the place of a flaw, by hand', () => {
  const project = fromTemplate('plate', 'T');
  const flaw = {
    ...hiddenFlaw(project, seeded(4)),
    kind: 'crack',
    x: mm(1),
    z: mm(10),
    height: mm(4),
    angle: 90,
    y: mm(5),
    length: mm(12),
  };
  const place = placeOfFlaw(project, flaw as never);
  expect(place?.x).toBeCloseTo(mm(1), 9);
  expect(place?.top).toBeCloseTo(mm(8), 9);
  expect(place?.height).toBeCloseTo(mm(4), 9);
  expect([place?.along, place?.length]).toEqual([mm(5), mm(12)]);
});

/** One question of each topic, worked out here with other words than in the source. */
const BY_HAND: Record<string, (g: Record<string, number>) => number> = {
  wedge: ({ v = 0, c = 0, a = 0 }) => (Math.asin((Math.sin((a * Math.PI) / 180) * v) / c) * 180) / Math.PI,
  skip: ({ T = 0, a = 0 }) => 2 * T * Math.tan((a * Math.PI) / 180),
  depth: ({ T = 0, a = 0, s = 0 }) =>
    T - (s - T / Math.cos((a * Math.PI) / 180)) * Math.cos((a * Math.PI) / 180),
  wavelength: ({ f = 0, c = 0 }) => c / f,
  near: ({ D = 0, f = 0, c = 0 }) => (D * D - (c / f) ** 2) / ((4 * c) / f),
  drop: ({ from = 0, to = 0 }) => 20 * Math.log10(from / to),
  pcs: ({ T = 0, a = 0 }) => (4 / 3) * T * Math.tan((a * Math.PI) / 180),
  tip: ({ pcs = 0, c = 0, t = 0 }) => Math.sqrt(((c * t) / 2) ** 2 - (pcs / 2) ** 2),
};
it.each(TOPIC_NAMES)('questions: %s, by hand', (topic) => {
  const random = seeded(9);
  for (let i = 0; i < 40; i++) {
    const q = ask(topic, random);
    const given = Object.fromEntries(Object.entries(q.given).map(([k, v]) => [k, v.value]));
    expect(q.answer.value).toBeGreaterThan(0);
    // The numbers on the screen lead to our answer well inside the limit.
    expect(
      Math.abs((BY_HAND[topic] as (g: Record<string, number>) => number)(given) - q.answer.value),
    ).toBeLessThan(q.within / 2);
  }
});

it('the next question is of the weakest topic, and not the same twice', () => {
  expect(nextTopic({ wedge: { right: 3, all: 3 }, skip: { right: 0, all: 2 } })).toBe('skip');
  expect(nextTopic({ skip: { right: 0, all: 2 } }, 'skip')).not.toBe('skip');
});

it('own readings beside ours: dB and depth by hand, mean and largest', () => {
  const kept = (height: number, z: number, real?: Indication['real']) => ({ height, z, real }) as Indication;
  const a = kept(80, mm(10), { height: 40, z: mm(11) });
  const b = kept(50, mm(20), { height: 100, z: null });
  expect(heightApart(a)).toBeCloseTo(-6.0206, 4);
  expect(depthApart(a)).toBeCloseTo(mm(1), 9);
  expect(depthApart(b)).toBeNull();
  const all = readingsOf([a, b, kept(30, 0)]);
  expect(all.height?.n).toBe(2);
  expect(all.height?.mean).toBeCloseTo(0, 9);
  expect(all.height?.most).toBeCloseTo(6.0206, 4);
  expect(all.depth).toEqual({ n: 1, mean: expect.closeTo(mm(1), 9), most: expect.closeTo(mm(1), 9) });
});
