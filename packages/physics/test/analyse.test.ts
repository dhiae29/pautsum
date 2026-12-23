import {
  fromTemplate,
  newFlaw,
  type Drop,
  type Flaw,
  type Group,
  type Project,
  type Weld,
} from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import {
  awayFrom,
  equalDisc,
  groupSignals,
  halfDrop,
  holesOn,
  indicationsOf,
  planGroup,
  placesOf,
  pointCurve,
  scansOf,
  screenOf,
} from '../src/index.ts';

vi.setConfig({ testTimeout: 60_000 });

/** The first group of the plate template on a 20 mm plate with a flush weld, and gate A inside the plate. */
function found(flaws: Partial<Flaw>[], drop: Drop = 6) {
  const p = fromTemplate('plate', 'T');
  const group = { ...(p.groups[0] as Group), gateAFrom: 0.05, gateATo: 0.066, gateALevel: 20 };
  const flat = {
    ...p,
    part: { ...p.part, thickness: 0.02 },
    weld: { ...p.weld, capHeight: 0, rootHeight: 0 } as Weld,
    groups: [group],
    signal: { ...p.signal, noise: 100 },
  } as Project;
  const project = {
    ...flat,
    flaws: flaws.map((f, i) => ({ ...newFlaw(flat, f.kind ?? 'fusion', `${i}`), ...f }) as Flaw),
  };
  const signals = groupSignals(project, 0);
  if (typeof signals === 'string') throw new Error(signals);
  const plan = planGroup(project, group);
  const screen = screenOf(project, group, signals);
  const scans = scansOf(screen, group, plan, placesOf(project), 160);
  return { list: indicationsOf(project, group, plan, screen, scans, drop), scans, signals };
}
const wall: Partial<Flaw> = { kind: 'fusion', z: 0.01, height: 0.004 };

it('one lack of fusion is one indication: length within 1 mm, middle within 0.5 mm, depth within the flaw', () => {
  const { list } = found([{ ...wall, length: 0.04, y: 0.005 }]);
  const [one] = list;
  expect(list.length).toBe(1);
  expect(Math.abs((one?.length ?? 0) - 0.04)).toBeLessThan(1e-3);
  expect(Math.abs((one?.along ?? 0) - 0.005)).toBeLessThan(0.5e-3);
  expect(Math.abs((one?.z ?? 0) - 0.01)).toBeLessThan(2e-3);
  // The upper or the lower surface, 20 mm plate.
  const [high, low] = one?.depths ?? [0, 0];
  expect(one?.ligament).toBeCloseTo(Math.min(high, 0.02 - low), 4);
});

it('two flaws in one scan are two indications, each with its own size', () => {
  const { list } = found([
    { ...wall, length: 0.02, y: -0.025 },
    { ...wall, length: 0.03, y: 0.02 },
  ]);
  const sizes = list.sort((a, b) => a.along - b.along).map((f) => [f.along, f.length ?? 0]);
  expect(sizes.length).toBe(2);
  [
    [-0.025, 0.02],
    [0.02, 0.03],
  ].forEach(([along, length], i) => {
    expect(Math.abs((sizes[i]?.[0] ?? 0) - (along as number))).toBeLessThan(0.5e-3);
    expect(Math.abs((sizes[i]?.[1] ?? 0) - (length as number))).toBeLessThan(1e-3);
  });
});

it('the end view holds the highest echo of all places, and an echo all along the scan is called shape', () => {
  const { scans, signals } = found([{ ...wall, length: 0.02 }]);
  const highest = (a: ArrayLike<number>) => Array.from(a).reduce((x, y) => Math.max(x, y), 0);
  expect(scans.end.length).toBe(signals.beams * signals.samples);
  expect(highest(scans.end)).toBeGreaterThanOrEqual(highest(scans.top) * 0.98);
  // As long as the scan: no end to be seen.
  const [one] = found([{ ...wall, length: 0.3 }]).list;
  expect(one).toMatchObject({ length: null, hint: 'shape' });
});

it('12 dB drop measures at a quarter of the height', () => {
  // A roof: 100 at the top, 4 less with every place.
  const line = Array.from({ length: 61 }, (_, i) => Math.max(0, 100 - 4 * Math.abs(i - 30)));
  expect(halfDrop(line, 1e-3, 40, 6)?.length).toBeCloseTo(0.025, 6);
  expect(halfDrop(line, 1e-3, 40, 12)?.length).toBeCloseTo(0.0375, 6);
});

it('DGS: the curve of a flat reflector, and the diameter that comes back from another one', () => {
  const p = fromTemplate('bolt', 'T');
  const group = { ...(p.groups[0] as Group) };
  const speed = planGroup(p, group).c;
  const at = (path: number, diameter: number) => {
    const all = holesOn(p, group, speed, [{ path, radius: diameter / 2, flat: true }]);
    if (typeof all === 'string') throw new Error(all);
    return all[Math.floor(all.length / 2)]?.[0] as number;
  };
  const dB = (a: number, b: number) => 20 * Math.log10(a / b);
  const far = 0.4;
  // Far away: 12 dB for twice the distance and for twice the diameter.
  expect(Math.abs(dB(at(far, 3e-3), at(2 * far, 3e-3)) - 12.041)).toBeLessThan(0.5);
  for (const d of [2e-3, 4e-3])
    expect(Math.abs(equalDisc(dB(at(far, d), at(far, 3e-3)), 3e-3) - d)).toBeLessThan(0.1e-3);
});

it('distances and the TOFD curve by hand', () => {
  const edge = { a: [0, 0], b: [0.01, 0], bulge: 0, role: 'scan' } as const;
  expect(awayFrom(edge, [0.004, 0.003])).toBeCloseTo(0.003, 12);
  expect(awayFrom(edge, [0.013, 0.004])).toBeCloseTo(0.005, 12);
  // A half circle of radius 5 mm.
  const round = { ...edge, bulge: 1 };
  const away = [awayFrom(round, [0.005, 0.007]), awayFrom(round, [0.005, -0.007])];
  expect(Math.min(...away)).toBeCloseTo(0.002, 12);
  expect(Math.max(...away)).toBeCloseTo(Math.hypot(0.005, 0.007), 12);
  // 3-4-12-13.
  expect(pointCurve(0.03, 0.04, 0.12)).toBeCloseTo(0.13, 12);
});
