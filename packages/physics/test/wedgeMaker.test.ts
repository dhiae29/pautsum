import {
  atTemperature,
  defaultProject,
  LIBRARY,
  missing,
  newGroup,
  type Material,
  type Probe,
  type Wedge,
} from '@ultrasim/core';
import { expect, test } from 'vitest';
import {
  computedWedge,
  delaysOf,
  type Beam,
  elementsOf,
  measuredWedge,
  planGroup,
  refract,
} from '../src/index.ts';

const words = { name: 'Test', note: 'Test' };
const probeOf = (name: string) => LIBRARY.find((e) => e.record.name === name)?.record as Probe;
const ask = { velocity: 2330, under: 0.004 };
const DEG = Math.PI / 180;

/** Time of the fastest way from a point in the wedge to a point in the part, by trying points of the face. */
function fastest(x: number, h: number, px: number, pz: number, v: number, c: number): [number, number] {
  let [low, high] = [Math.min(x, px), Math.max(x, px)];
  const time = (s: number) => Math.hypot(s - x, h) / v + Math.hypot(px - s, pz) / c;
  for (let i = 0; i < 200; i++) {
    const [a, b] = [low + (high - low) / 3, high - (high - low) / 3];
    if (time(a) < time(b)) high = b;
    else low = a;
  }
  return [time(low), low];
}

/**
 * Ray tracing without Snell: every element fires at once, and the way to a far point is the fastest one (Fermat). At
 * the nominal angle all elements arrive together. At 2 degrees more or less they do not.
 */
test.each([
  ['5L16-A1', 'T', 45],
  ['5L16-A1', 'T', 60],
  ['5L64-A12', 'T', 55],
  ['5L64-A32', 'T', 70],
  ['5L64-A12', 'L', 60],
  ['5L64-A12', 'L', 0],
] as const)('a computed wedge for %s sends %s waves at %i degrees', (name, wave, nominal) => {
  const probe = probeOf(name);
  const { cL, cT } = defaultProject('T').material as { cL: number; cT: number };
  const c = wave === 'L' ? cL : cT;
  const wedge = computedWedge({ probe, wave, nominal, c, ...ask }, words) as Wedge;
  expect(typeof wedge).toBe('object');
  expect(missing({ type: 'wedge', record: wedge })).toEqual([]);
  const { at } = elementsOf({ ...newGroup('1', probe), wedge });
  const spread = (angle: number) => {
    const far = 1000;
    // Measured against a plane wave, because the far point is not at infinity for elements at different places.
    const times = at.map(([x, h]) => {
      const [t, s] = fastest(x, h, far * Math.sin(angle * DEG), far * Math.cos(angle * DEG), ask.velocity, c);
      // The bow of the wavefront at this distance.
      return t - (s * Math.cos(angle * DEG)) ** 2 / (2 * far * c);
    });
    return Math.max(...times) - Math.min(...times);
  };
  expect(spread(nominal)).toBeLessThan(1e-9);
  expect(spread(nominal + 2)).toBeGreaterThan(2e-8);
  // All rays up to the nominal angle leave through the contact face.
  for (const [x, h] of at) {
    const exit = x + h * Math.tan((wedge.angle as number) * DEG);
    expect(exit).toBeLessThan(wedge.front as number);
    expect(exit).toBeGreaterThan((wedge.front as number) - (wedge.length as number));
  }
});

test('a computed wedge works in a plan: the beam at the nominal angle needs no delays', () => {
  const p = defaultProject('T');
  const probe = probeOf('5L16-A1');
  const wedge = computedWedge(
    { probe, wave: 'T', nominal: 60, c: p.material.cT as number, ...ask },
    words,
  ) as Wedge;
  const group = {
    ...newGroup('1', probe, wedge),
    kind: 'single' as const,
    focusOn: 'none' as const,
    first: 1,
    active: 16,
  };
  const project = { ...p, groups: [group] };
  const plan = planGroup(project, group);
  const beam = plan.beams[0] as Beam;
  expect(beam.angle).toBeCloseTo(60, 6);
  const delays = delaysOf(project, group, beam) ?? [];
  expect(delays.length).toBeGreaterThan(1);
  expect(Math.max(...delays) - Math.min(...delays)).toBeLessThan(1e-12);
});

test('what cannot be worked out is said', () => {
  const probe = probeOf('5L16-A1');
  const base = { probe, wave: 'T' as const, nominal: 60, c: 3240, ...ask };
  expect(computedWedge({ ...base, probe: { ...probe, pitch: null } }, words)).toBe('noSize');
  expect(computedWedge({ ...base, probe: { ...probe, kind: 'dual-linear' } }, words)).toBe('dual');
  expect(computedWedge({ ...base, velocity: 6000 }, words)).toBe('noAngle');
  expect(computedWedge({ ...base, probe: { ...probe, elements: 256, pitch: 0.004 } }, words)).toBe(
    'tooLarge',
  );
});

/** By hand: h1 = 5 mm and h16 = 5 + 15 x 0.6 x sin 39 = 10.6639 mm at 2330 m/s give 4.29185 and 9.15356 µs. */
test('the angle and height of a wedge come back from the echoes of its face', () => {
  const m = { elements: 16, pitch: 0.0006, velocity: 2330, first: 4.29185e-6, last: 9.15356e-6 };
  const r = measuredWedge(m) as { angle: number; height: number };
  expect(r.angle).toBeCloseTo(39, 2);
  expect(r.height).toBeCloseTo(0.005, 7);
  expect(measuredWedge({ ...m, first: m.last, last: m.first })).toBe('notStraight');
  expect(measuredWedge({ ...m, elements: 1 })).toBe('noSize');
});

/** Vietnam National University, AISI 1018: 5931 m/s at 0 °C and 5894 m/s at 50 °C, 3229 m/s at 0 °C. */
test('speed against temperature agrees with the published ends of the range', () => {
  const steel = LIBRARY.find((e) => e.record.name === 'Steel AISI 1018')?.record as Material;
  const cold = atTemperature('material', steel, 0).record;
  const hot = atTemperature('material', steel, 50).record;
  expect(Math.abs((cold.cL as number) - 5931)).toBeLessThan(4);
  expect(Math.abs((hot.cL as number) - 5894)).toBeLessThan(4);
  expect(Math.abs((cold.cT as number) - 3229)).toBeLessThan(2);
  expect(hot.typed).toEqual(['temperature', 'cL', 'cT']);
  // There and back is the same speed.
  expect(atTemperature('material', hot, 15).record.cL).toBeCloseTo(steel.cL as number, 9);
  // Evident: Ultem 2470 m/s at 24 °C, 2270 m/s at 150 °C.
  const ultem = LIBRARY.find((e) => e.record.name === 'Ultem')?.record as Material;
  expect(Math.abs((atTemperature('material', ultem, 150).record.cL as number) - 2270)).toBeLessThan(1);
});

test('without a known change nothing is guessed', () => {
  const { material } = defaultProject('T');
  expect(atTemperature('material', material, 80)).toEqual({
    record: material,
    needs: ['material.temperature', 'material.cLT', 'material.cTT'],
  });
});

/** Evident, high-temperature wedge: 60 degrees at room temperature is found at 63 degrees when wedge and steel are hot. */
test('a hot wedge and hot steel steepen the beam, as published', () => {
  const inside = refract(60, 3240, 2470) as number;
  const hot = refract(inside, 2270, 3103) as number;
  expect(hot).toBeGreaterThan(62.5);
  expect(hot).toBeLessThan(65);
});
