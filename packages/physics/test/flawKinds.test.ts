import {
  CHOICES,
  defaultProject,
  fromTemplate,
  newFlaw,
  sectionOf,
  SIMPLE_FLAWS,
  type Flaw,
  type FlawKind,
  type Point,
} from '@ultrasim/core';
import { expect, test } from 'vitest';
import { faceSpot } from '../src/signals/echo.ts';
import { reflectorsOf, reviewFlaws } from '../src/index.ts';

const sure = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
};

const project = defaultProject('x');
const section = sectionOf(project);
const steel = { cL: 5920, cT: 3240 } as Parameters<typeof faceSpot>[0];

test('every kind has reflectors, or says that it gives no echo', () => {
  for (const kind of CHOICES['flaw.kind']) {
    const flaw = newFlaw(project, kind, 'A');
    const found = reflectorsOf(section, flaw);
    if (!found) throw new Error(kind);
    if (kind === 'transverse') {
      expect(found.parts).toEqual([]);
      expect(reviewFlaws({ ...project, flaws: [flaw] })).toEqual([{ flaw: 0, code: 'flawFlatOn' }]);
    } else expect(found.parts.length, kind).toBeGreaterThan(0);
  }
});

test('a beam turned by its skew meets a crack across the weld, so nothing is said', () => {
  const plate = fromTemplate('plate', 'x');
  const flaws = [newFlaw(plate, 'transverse', 'A')];
  const codes = (skew: number) =>
    reviewFlaws({ ...plate, flaws, groups: plate.groups.map((g) => ({ ...g, skew })) }).map((n) => n.code);
  expect(codes(0)).toContain('flawFlatOn');
  expect(codes(20)).not.toContain('flawFlatOn');
});

// PHYSICS.md 6: flat faces with tips, a hole, a flat-bottom hole. All others are simplified shapes and must say so.
test('only flaws with a reflector of their own are not marked as a simple model', () => {
  const own: FlawKind[] = [
    'crack',
    'toe',
    'rootCrack',
    'fusion',
    'penetration',
    'lamination',
    'notch',
    'hole',
    'disc',
  ];
  expect(CHOICES['flaw.kind'].filter((k) => !SIMPLE_FLAWS.includes(k)).sort()).toEqual([...own].sort());
});

test('a fork is not a tip, and the ends of the branches are', () => {
  const { parts } = sure(reflectorsOf(section, newFlaw(project, 'branched', 'A') as Flaw));
  const tips = parts.flatMap((p) => (p.kind === 'face' ? [p.tipA, p.tipB] : []));
  expect(tips.filter(Boolean)).toHaveLength(2);
});

test('a tube is as long along the weld as it is thick', () => {
  const tube = { ...newFlaw(project, 'wormhole', 'A'), diameter: 2e-3 };
  expect(reflectorsOf(section, tube)?.half).toBeCloseTo(1e-3, 12);
});

// Straight back from a face: exp(-2 k^2 rms^2). 5 MHz shear, 3240 m/s: k = 9696.3 per metre. rms 50 um: k rms = 0.48481,
// so exp(-0.470089) = 0.62495. Along the face nothing changes across it, and nothing is lost.
test('a rough face loses exp(-2 k^2 rms^2) of its mirror echo', () => {
  const f = Float64Array.of(5e6);
  const n: Point = [0, -1];
  const make = (rough: number) => faceSpot(steel, ['T', 'T'], [0, 0], n, 1e-4, 1e-3, rough);
  const down = { dx: 0, dz: 1 };
  const size = ([x, y]: readonly [number, number]) => Math.hypot(x, y);
  const back = (rough: number) => size(sure(make(rough).back(down, down, f)[0]));
  expect(back(50e-6) / back(0)).toBeCloseTo(0.62495, 4);
  // At 60 degrees there and back only cos 60 of k counts: exp(-0.470089 / 4) = 0.88912.
  const way = { dx: Math.sqrt(3) / 2, dz: 0.5 };
  const askew = (rough: number) => size(sure(make(rough).back(way, way, f)[0]));
  expect(askew(50e-6) / askew(0)).toBeCloseTo(0.88912, 4);
});
