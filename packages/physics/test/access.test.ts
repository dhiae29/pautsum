import { fromTemplate, OPEN_ACCESS, type Access, type Group, type Project } from '@ultrasim/core';
import { expect, test } from 'vitest';
import { coverageOf, dataKey, planGroup, type Shape } from '../src/index.ts';

const plate = fromTemplate('plate', 'T');
const plans = (p: Project) => p.groups.map((g) => planGroup(p, g));
const withAccess = (p: Project, access: Partial<Access>): Project => ({
  ...p,
  access: { ...OPEN_ACCESS, ...access },
});
const lug = (from: number, to: number, face: 'top' | 'bottom' = 'top') => ({
  obstructions: [{ name: 'Lug', face, from, to }],
});
const codes = (p: Project, i = 0) => (plans(p)[i] as ReturnType<typeof planGroup>).trouble.map((t) => t.code);
/** One probe that moves back over 300 mm. */
const moving: Project = {
  ...plate,
  groups: [{ ...(plate.groups[0] as Group), kind: 'single', travel: 0.3 }],
};

test('a probe cannot stand on an obstruction, not even with its edge', () => {
  const { front, back } = plans(plate)[0]?.shapes[0] as Shape;
  const [low, high] = [Math.min(front, back), Math.max(front, back)];
  for (const o of [
    lug(low - 0.01, low + 1e-4),
    lug(high - 1e-4, high + 0.01),
    lug(low + 0.005, low + 0.006),
  ]) {
    const now = withAccess(plate, o);
    expect(plans(now)[0]?.beams).toEqual([]);
    expect(codes(now)).toContain('obstructed');
  }
  // Beside it, or on the other surface, nothing changes.
  for (const o of [lug(low - 0.01, low), lug(high, high + 0.01), lug(low, high, 'bottom')])
    expect(plans(withAccess(plate, o))).toEqual(plans(plate));
});

test('one side or one surface: the other groups fall away, and the coverage with them', () => {
  const now = withAccess(plate, { sides: 'before' });
  const beams = plans(now).map((p) => p.beams.length);
  now.groups.forEach((g, i) => expect((beams[i] as number) > 0).toBe(g.side === 'before'));
  expect(
    codes(
      now,
      plate.groups.findIndex((g) => g.side === 'after'),
    ),
  ).toContain('noAccess');
  expect(coverageOf(now, plans(now))?.weld).toBeLessThan(coverageOf(plate, plans(plate))?.weld as number);
  expect(plans(withAccess(plate, { faces: 'bottom' })).flatMap((p) => p.beams)).toEqual([]);
  expect(plans(withAccess(plate, { faces: 'top' }))).toEqual(plans(plate));
});

test('a moving probe leaves a gap where the obstruction is, and nothing is counted across it', () => {
  const free = plans(moving)[0] as ReturnType<typeof planGroup>;
  const { front, back } = free.shapes[0] as Shape;
  // The probe stands on the left and moves to the left: 2 mm of something 50 mm behind its first place.
  const at = Math.min(front, back) - 0.05;
  const now = withAccess(moving, lug(at, at + 0.002));
  const plan = plans(now)[0] as ReturnType<typeof planGroup>;
  expect(plan.beams.length).toBeGreaterThan(0);
  expect(plan.beams.length).toBeLessThan(free.beams.length);
  expect(plan.beams.filter((b) => b.afterGap)).toHaveLength(1);
  // By hand: every place where the body covers the obstruction is lost, over its own length and 2 mm.
  const long = Math.abs(front - back) + 0.002;
  const step = 0.3 / (free.beams.length - 1);
  expect(Math.abs((free.beams.length - plan.beams.length) * step - long)).toBeLessThanOrEqual(step + 1e-9);
});

test('two probes: when one cannot stand, the pair gives nothing', () => {
  const tofd = fromTemplate('tofd', 'T');
  const i = tofd.groups.findIndex((g) => g.kind === 'tofd');
  const plan = plans(tofd)[i] as ReturnType<typeof planGroup>;
  const one = plan.shapes[1] as Shape;
  const now = withAccess(tofd, lug(Math.min(one.front, one.back), Math.max(one.front, one.back)));
  expect(plans(now)[i]).toMatchObject({ beams: [], cone: null });
});

test('a TFM picture is worked out again when the access changes', () => {
  const tfm = fromTemplate('tfm', 'T');
  expect(dataKey(withAccess(tfm, lug(0, 1)), 0)).not.toBe(dataKey(tfm, 0));
});
