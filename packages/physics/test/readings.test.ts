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

// The readings of the owner. No limit yet: it comes from the spread of repeated readings, not from the result.
for (const readings of data as Readings[])
  it(`readings: ${readings.name}, ${readings.date}`, ({ annotate }) => {
    const off = differences(readings);
    expect(off.every(Number.isFinite)).toBe(true);
    return annotate(
      readings.rows.map((r, i) => `${r.angle}°: ${(off[i] as number).toFixed(1)} dB`).join(', '),
    );
  });
