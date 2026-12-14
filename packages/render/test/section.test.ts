import {
  defaultProject,
  PARTS,
  weldsFor,
  withPart,
  withWeld,
  type PartKind,
  type Project,
} from '@ultrasim/core';
import { expect, test } from 'vitest';
import { LABEL, dimensions, fitView, pick, toPart, toScreen, zoomView } from '../src/index.ts';

const project = defaultProject('Plate');

const apart = (p: Project) => {
  const all = dimensions(p, fitView(p, 900, 600));
  all.forEach(({ at: [x, y], field }, i) =>
    all
      .slice(i + 1)
      .forEach((o) =>
        expect(
          Math.abs(x - o.at[0]) >= 2 * LABEL.field || Math.abs(y - o.at[1]) >= 28,
          `${p.part.kind} ${p.weld?.kind}: ${field} on ${o.field}`,
        ).toBe(true),
      ),
  );
};

test('fit shows the weld and its HAZ inside the view', () => {
  const v = fitView(project, 800, 500);
  const [x, y] = toScreen(v, [-0.0219, 0]);
  const [x2, y2] = toScreen(v, [0.0219, 0.021]);
  expect(Math.min(x, y)).toBeGreaterThan(0);
  expect(x2).toBeLessThan(800);
  expect(y2).toBeLessThan(500);
});

test('zoom keeps the point under the cursor', () => {
  const v = fitView(project, 800, 500);
  const before = toPart(v, 300, 200);
  const after = toPart(zoomView(v, 1.7, 300, 200), 300, 200);
  expect(after[0]).toBeCloseTo(before[0], 12);
  expect(after[1]).toBeCloseTo(before[1], 12);
});

// Half width at 10 mm depth, by hand: 1.5 + (20 - 2 - 10) tan 30 = 6.119 mm
test('picks weld, plate or nothing', () => {
  expect(pick(project, [0.0061, 0.01])).toBe('weld');
  expect(pick(project, [0.0062, 0.01])).toBe('part');
  expect(pick(project, [0.0014, 0.0195])).toBe('weld');
  expect(pick(project, [0.05, -0.001])).toBeNull();
  expect(pick(project, [0.2, 0.01])).toBeNull();
});

test('the thickness line is as long as the plate is thick', () => {
  const v = fitView(project, 800, 500);
  const line = dimensions(project, v).find((d) => d.field === 'part.thickness')?.arrows[0];
  expect(((line?.[3] ?? 0) - (line?.[1] ?? 0)) / v.scale).toBeCloseTo(0.02, 9);
});

test('number boxes never cover each other, also on a thin plate', () => {
  for (const [thickness, haz, rootGap] of [
    [0.003, 0, 0],
    [0.02, 0.01, 0.003],
    [0.1, 0.005, 0.02],
  ] as const) {
    apart({
      ...project,
      part: { ...project.part, thickness },
      weld: { ...project.weld, haz, rootGap },
    } as Project);
  }
});

test('nor on any other part, and every one fits in the panel', () => {
  for (const kind of Object.keys(PARTS) as PartKind[]) {
    const p = withPart(project, kind);
    for (const q of [p, ...weldsFor(kind).map((w) => withWeld(p, w))]) {
      apart(q);
      const v = fitView(q, 900, 600);
      expect(v.scale).toBeGreaterThan(0);
      for (const { at, field } of dimensions(q, v)) {
        const name = `${kind} ${q.weld?.kind} ${field} ${at.join()}`;
        expect(at[0] - LABEL.field, name).toBeGreaterThanOrEqual(0);
        expect(at[0] + LABEL.field, name).toBeLessThanOrEqual(900);
        expect(at[1], name).toBeGreaterThan(14);
        expect(at[1], name).toBeLessThan(586);
      }
    }
  }
});
