import {
  fromTemplate,
  sectionOf,
  withPart,
  withWeld,
  type Flaw,
  type Group,
  type Project,
} from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import {
  contactOf,
  groupSignals,
  heights,
  placesOf,
  planGroup,
  scansOf,
  screenOf,
  signalAt,
  zonesOf,
  type GroupSignals,
} from '../src/index.ts';

vi.setConfig({ testTimeout: 60_000 });
const mm = (v: number) => v / 1000;
const start = fromTemplate('zonal', 'T');
const group = start.groups[0] as Group;
const flaw = start.flaws[0] as Flaw;
const plan = (p: Project, g: Group = group) => planGroup({ ...p, groups: [g] }, g);
const scans = (p: Project) => {
  const s = groupSignals(p, 0) as GroupSignals;
  const screen = screenOf(p, p.groups[0] as Group, s);
  return { s, screen, ...scansOf(screen, group, planGroup(p, group), placesOf(p), 100) };
};

// Single V of 16 mm, 30 degrees, gap 3 mm, root face 2 mm: the face runs from (-9.583, 0) to (-1.5, 14).
it('zones: the bevel in five equal pieces and the root face, places by hand', () => {
  const zones = zonesOf(sectionOf(start), 1, mm(3));
  expect(zones.map((z) => [z.from * 1e3, z.to * 1e3].map((v) => +v.toFixed(6)))).toEqual([
    [0, 2.8],
    [2.8, 5.6],
    [5.6, 8.4],
    [8.4, 11.2],
    [11.2, 14],
    [14, 16],
  ]);
  zones.slice(0, 5).forEach((z) => {
    expect(z.at[0]).toBeCloseTo(-(mm(1.5) + (mm(14) - z.at[1]) * Math.tan(Math.PI / 6)), 9);
    // Square to a face 30 degrees from upright.
    expect(z.out[0]).toBeCloseTo(-Math.cos(Math.PI / 6), 9);
    expect(z.out[1]).toBeCloseTo(Math.sin(Math.PI / 6), 9);
  });
  // The other side is the mirror image.
  const other = zonesOf(sectionOf(start), -1, mm(3));
  other.forEach((z, i) => expect(z.at[0]).toBeCloseTo(-(zones[i]?.at[0] ?? 0), 9));
});

it('every bevel zone is met square on, at its middle, after the way by hand', () => {
  const { beams, trouble } = plan(start);
  expect(beams).toHaveLength(6);
  for (const { zone, angle, legs } of beams.slice(0, 5)) {
    if (!zone) throw new Error('no zone');
    expect(zone.off).toBeLessThan(0.3);
    expect(Math.abs(angle - 60)).toBeLessThan(0.3);
    // Down, one bounce, up to the zone: (2 T - z) / cos 60.
    expect(Math.abs(zone.path - (mm(32) - zone.at[1]) / Math.cos((angle * Math.PI) / 180))).toBeLessThan(
      mm(0.05),
    );
    const last = legs.at(-1);
    if (!last) throw new Error('no leg');
    // Distance of the zone from the line of the beam.
    const [dx, dz] = [last.b[0] - last.a[0], last.b[1] - last.a[1]];
    const away = Math.abs(dx * (zone.at[1] - last.a[1]) - dz * (zone.at[0] - last.a[0])) / Math.hypot(dx, dz);
    expect(away).toBeLessThan(mm(0.05));
  }
  // The root face stands upright. 70 degrees is the steepest allowed, so 20 are left, and it is said.
  expect(beams[5]?.zone?.off).toBeCloseTo(20, 0);
  expect(trouble).toEqual([expect.objectContaining({ code: 'zoneOff', count: 1 })]);
});

it('another angle from square is met too, on every kind of bevel', () => {
  // Steep bevels are met far from square only: closer, the beam would run along the wall.
  for (const [weld, zoneTilt] of [
    ['single-v', 10],
    ['double-v', 10],
    ['single-u', 30],
    ['single-j', 25],
    ['narrow-gap', 25],
  ] as const) {
    const p = withWeld(start, weld);
    const { beams } = plan(p, { ...group, zoneTilt, angleFrom: 35, angleTo: 80 });
    expect(beams.length, weld).toBeGreaterThan(0);
    const good = beams.filter((b) => Math.abs((b.zone?.off ?? 99) - zoneTilt) < 0.5);
    expect(good.length / beams.length, weld).toBeGreaterThan(0.5);
  }
});

it('strip chart: a flaw stands highest in its own strip, on the face; far strips stay quiet', () => {
  const p = { ...start, groups: [group] };
  const { s, top, shift } = scans(p);
  const at = (places: number, b: number) => places * s.beams + b;
  const middle = (placesOf(p) - 1) / 2;
  expect(top[at(middle, 2)]).toBeGreaterThan(100);
  expect(Math.abs(shift?.[at(middle, 2)] ?? 9)).toBeLessThan(mm(0.3));
  // It ends 0.4 mm from the next zone. The beam is wider than a zone, so that strip hears it too, at least 6 dB less.
  for (const b of [1, 3])
    expect(top[at(middle, b)], String(b)).toBeLessThan((top[at(middle, 2)] as number) / 2);
  for (const b of [0, 4, 5]) expect(top[at(middle, b)], String(b)).toBeLessThan(group.gateALevel);
  // Away from the flaw every strip is quiet.
  for (let b = 0; b < s.beams; b++) expect(top[at(2, b)]).toBeLessThan(group.gateALevel);
  const moved = scans({ ...p, flaws: [{ ...flaw, z: mm(12.6) }] });
  expect(moved.top[at(middle, 4)]).toBeGreaterThan(100);
  expect(moved.top[at(middle, 2)]).toBeLessThan(group.gateALevel);
});

it('lost contact: 20 dB leave a tenth of the echo, only where it is lost', () => {
  const p = { ...start, groups: [group], signal: { ...start.signal, noise: 120 } };
  const lost = { ...p, signal: { ...p.signal, lost: 20, lostFrom: mm(-1), lostTo: mm(2) } };
  expect([...contactOf(lost)].filter((v) => v < 1)).toHaveLength(4);
  const [a, b] = [scans(p), scans(lost)];
  const middle = (placesOf(p) - 1) / 2;
  const high = (x: typeof a, place: number) => Math.max(...heights(signalAt(x.screen, 2, place)));
  expect(high(b, middle) / high(a, middle)).toBeCloseTo(0.1, 2);
  expect(high(b, middle - 3)).toBeCloseTo(high(a, middle - 3), 6);
});

it('no fusion face: no beams and a word about it, never an error', () => {
  expect(plan(withPart(start, 'plain-plate')).trouble).toEqual([{ code: 'zoneFar', count: 0 }]);
  expect(groupSignals(withPart(start, 'plain-plate'), 0)).toBe('noBeams');
});
