import { expect, it } from 'vitest';
import data from './data/readings.json' with { type: 'json' };
import { differences, gainsOf, jobOf, type Readings } from './readings.ts';

const made: Omit<Readings, 'rows'> = {
  name: 'made up',
  date: '',
  probe: {},
  wedge: {},
  group: {},
  speed: 3240,
};
const holes = [45, 55, 60, 70].map((angle) => ({ angle, depth: 0.015, diameter: 0.003 }));

it('readings: an instrument that agrees gives 0 dB, whatever its own gain', () => {
  const ours = gainsOf(jobOf(made), holes);
  const rows = holes.map((hole, i) => ({ ...hole, gain: (ours[i] as number) + 37.2 }));
  for (const d of differences({ ...made, rows })) expect(Math.abs(d)).toBeLessThan(1e-9);
});

it('readings: a row that is 4 dB off stands out by 4 dB from the others', () => {
  const ours = gainsOf(jobOf(made), holes);
  const rows = holes.map((hole, i) => ({ ...hole, gain: (ours[i] as number) + (i === 3 ? 4 : 0) }));
  const [a, b, c, d] = differences({ ...made, rows }) as [number, number, number, number];
  expect([a, b, c, d].map((v) => +v.toFixed(6))).toEqual([-1, -1, -1, 3]);
});

it('readings: an angle the group does not have is refused', () => {
  expect(() => gainsOf(jobOf(made), [{ angle: 80, depth: 0.015, diameter: 0.003 }])).toThrow('no beam');
});

/**
 * Echoes of 2 mm holes 5, 10, 15 ... mm deep in steel, measured by others; read from the pictures of the page to about
 * 0.3 dB on 2026-12-26, dB against the hole at 20 mm and 45°. 28 of 48 elements, 5 MHz, pitch 0.7 mm, wedge 21°.
 * https://www.extende.com/ndt-simulation/documentation/experimental-validation-of-civa-models/experimental-validation-of-civa-ultrasonic-models/ultrasound-calibration-defects/side-drilled-holes/ut-sdh-side-drilled-holes-at-different-depths-and-phased-array-probes/
 */
const PUBLISHED: [angle: number, heights: number[]][] = [
  [45, [-13.3, -8.7, -3.8, 0, -1.5, -4.4, -7.9]],
  [50, [-13.2, -9.7, -4.0, -0.6, -0.8, -3.8, -9.5]],
  [55, [-14.0, -11.0, -4.8, -1.8, -3.1, -6.7]],
  [60, [-14.4, -11.2, -5.7, -5.5, -7.5]],
];
/** Ours less measured. The page does not print the element length, the bandwidth or the wedge height: those are ours. */
const published = (focus: number) =>
  jobOf({
    ...made,
    speed: 3230,
    probe: { frequency: 5e6, bandwidth: 60, elements: 48, pitch: 0.7e-3, elevation: 12e-3 },
    wedge: { angle: 21, velocity: 2330, height: 6e-3 },
    group: {
      first: 11,
      active: 28,
      angleFrom: 45,
      angleTo: 60,
      angleStep: 5,
      focusOn: 'depth',
      focus,
    } as Readings['group'],
  });
function againstPublished(focus: number) {
  const project = published(focus);
  const rows = PUBLISHED.flatMap(([angle, heights]) =>
    heights.map((height, i) => ({ angle, height, depth: (i + 1) * 5e-3, diameter: 2e-3 })),
  );
  const gains = gainsOf(project, rows);
  return rows.map(({ depth, height }, i) => ({
    depth,
    off: (gains[3] as number) - (gains[i] as number) - height,
  }));
}
const most = (all: { off: number }[]) => Math.max(...all.map(({ off }) => Math.abs(off)));

// What was found, not a tolerance to reach: docs/VALIDATION.md.
it('published holes, focus 20 mm as printed: close down to 15 mm, up to 4.2 dB apart from the focus on', () => {
  const all = againstPublished(0.02);
  expect(most(all.filter(({ depth }) => depth < 0.016))).toBeLessThan(1.7);
  expect(most(all)).toBeLessThan(4.3);
});

it('published holes: with the focus 2 mm deeper every hole is within 2.3 dB', () => {
  expect(most(againstPublished(0.022))).toBeLessThan(2.3);
});

/** The same page: 45°, holes 4, 8, 12 ... 32 mm deep, five depths of focus, against the hole at 20 mm with focus 20 mm. */
const FOCUSED: [focus: number, heights: number[]][] = [
  [4, [-1, -6.5, -13.6, -18.2, -19.4, -21.4, -23.5, -24.7]],
  [12, [-12.4, -5.9, 1.4, -3, -5.8, -8.5, -12, -14.8]],
  [16, [-13.3, -8.6, -3.8, 0.9, -1.9, -4.8, -7.2, -9.5]],
  [20, [-13.6, -9.3, -6.6, -2.1, 0, -1.2, -3.5, -5.6]],
  [24, [-14.1, -10.7, -8.4, -6.1, -1.6, -0.6, -1.5, -2.5]],
];
it('published holes at 45°, five depths of focus as printed: 1.3 dB rms, 39 of 40 within 2.8 dB', () => {
  const holes = Array.from({ length: 8 }, (_, i) => ({ angle: 45, depth: (i + 1) * 4e-3, diameter: 2e-3 }));
  const zero = gainsOf(published(0.02), holes)[4] as number;
  const off = FOCUSED.flatMap(([focus, heights]) =>
    gainsOf(published(focus / 1000), holes).map((g, i) => Math.abs(zero - g - (heights[i] as number))),
  ).sort((a, b) => a - b);
  expect(off).toHaveLength(40);
  expect(Math.sqrt(off.reduce((s, x) => s + x * x, 0) / 40)).toBeLessThan(1.4);
  expect(off[38]).toBeLessThan(2.8);
  expect(off[39]).toBeLessThan(4);
});

// The readings of the owner. No limit yet: it comes from the spread of repeated readings, not from the result.
for (const readings of data as Readings[])
  it(`readings: ${readings.name}, ${readings.date}`, ({ annotate }) => {
    const off = differences(readings);
    expect(off.every(Number.isFinite)).toBe(true);
    return annotate(
      readings.rows.map((r, i) => `${r.angle}°: ${(off[i] as number).toFixed(1)} dB`).join(', '),
    );
  });
