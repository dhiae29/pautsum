/* eslint-disable @typescript-eslint/no-non-null-assertion -- places that the test itself put there */
import {
  fromTemplate,
  LIBRARY,
  newFlaw,
  newGroup,
  type Flaw,
  type Group,
  type Probe,
  type Project,
  type Wedge,
} from '@ultrasim/core';
import { describe, expect, it } from 'vitest';
import {
  faceEcho,
  faceEcho3,
  groupSignals,
  planGroup,
  rowDelays,
  type GroupSignals,
  type Vector,
} from '../src/index.ts';

const DEG = Math.PI / 180;
const dB = (a: number, b: number) => 20 * Math.log10(a / b);
const solid = { cL: 5900, cT: 3240 };

const matrix = LIBRARY.find((e) => e.record.name.startsWith('5M16x4-A11'))!.record as Probe;
const plate = fromTemplate('plate', 'T');
const wedge = (plate.groups[0] as Group).wedge as Wedge;
const rows: Group = {
  ...newGroup('M', matrix, wedge),
  first: 1,
  active: 16,
  angleFrom: 50,
  angleTo: 50,
  focusOn: 'none',
  legTo: 1,
};

/** A plate without a cap, 30 mm thick, with one group and one flaw. */
function job(group: Partial<Group>, flaw: Partial<Flaw> & Pick<Flaw, 'kind'>, scan = 0): Project {
  return {
    ...plate,
    part: { ...plate.part, thickness: 30e-3, width: 0.6 } as Project['part'],
    signal: { ...plate.signal, length: scan, step: 1e-3, noise: 60 },
    groups: [{ ...rows, ...group }],
    flaws: [{ ...newFlaw(plate, flaw.kind, 'F'), y: 0, ...flaw }],
  };
}
const run = (p: Project): GroupSignals => {
  const s = groupSignals(p, 0);
  if (typeof s === 'string') throw new Error(s);
  return s;
};
/** Highest echo of the flaw at each place of the scan, against the reference hole. */
const heights = ({ flaws, reference, samples }: GroupSignals) => {
  const { each, sheet } = flaws[0]!;
  return (each ?? [sheet]).map((s) => {
    let [h, at] = [0, 0];
    s.re.forEach((v, k) => {
      const now = Math.hypot(v, s.im[k]!);
      if (now > h) [h, at] = [now, k % samples];
    });
    return { h: h / reference, at };
  });
};
/** Place of a flaw that the beam meets at a depth. */
const metAt = (p: Project, z: number) => {
  const { a, b } = planGroup(p, p.groups[0]!).beams[0]!.legs[0]!;
  return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]);
};

describe('a face in space', () => {
  it('E3D1: gives the flat kernel when everything lies in one plane', () => {
    for (const wave of ['L', 'T'] as const)
      for (const [from, to, face] of [
        [50, 50, 0],
        [50, 62, 90],
        [-35, 20, 10],
      ] as const) {
        const [a, b, n] = [from, to, face].map((v) => [Math.sin(v * DEG), Math.cos(v * DEG)] as const) as [
          readonly [number, number],
          readonly [number, number],
          readonly [number, number],
        ];
        const up = ([x, z]: readonly [number, number]): Vector => [x, 0, z];
        const moves = (v: readonly [number, number]) => up(wave === 'L' ? v : [v[1], -v[0]]);
        const flat = faceEcho(solid, wave, a, wave, b, n);
        const space = faceEcho3(solid, wave, up(a), moves(a), up(b), moves(b), up(n));
        expect(space[0]).toBeCloseTo(flat[0], 3);
        expect(space[1]).toBeCloseTo(flat[1], 3);
      }
  });

  it('E3D1: a shear wave that moves along the face comes back whole, at every angle', () => {
    // Displacement twice that of the wave, force cT cos: 2 cT cos(angle) for an echo from the mirror direction.
    for (const angle of [0, 30, 60]) {
      const [s, c] = [Math.sin(angle * DEG), Math.cos(angle * DEG)];
      const k = faceEcho3(solid, 'T', [s, 0, c], [0, 1, 0], [-s, 0, c], [0, 1, 0], [0, 0, -1]);
      expect(k[0]).toBeCloseTo(2 * solid.cT * c, 6);
      expect(k[1]).toBeCloseTo(0, 6);
    }
  });
});

// Real sums over a whole scan: some seconds each, more on a busy computer.
describe('echoes in space', { timeout: 120_000 }, () => {
  it('E3D6: the echo of a crack across the weld does not hang on how fine it is cut', () => {
    // A quarter more height gives other pieces. With too few frequencies the echo jumped by 13 dB.
    const at = metAt(job({ steer: 12 }, { kind: 'hole' }), 15e-3);
    const top = (height: number) =>
      heights(
        run(job({ steer: 12 }, { kind: 'transverse', x: at, y: 6e-3, z: 15e-3, width: 4e-3, height }, 4e-3)),
      ).reduce((m, { h }) => Math.max(m, h), 0);
    const list = [2.6e-3, 2.8e-3, 3e-3, 3.2e-3].map(top);
    for (const [i, h] of list.slice(1).entries())
      expect(Math.abs(dB(h, list[i] as number))).toBeLessThan(1.5);
  });

  // One row of the same probe: it goes the quick way in the plane of the drawing. Its height is that of all four rows.
  const single = { ...matrix, kind: 'linear', rows: null, rowPitch: null, elevation: 8e-3 } as Probe;
  it.each([
    ['hole', { diameter: 2e-3, length: 60e-3 }, 0.3],
    ['disc', { diameter: 3e-3, angle: -50 }, 0.3],
    ['crack', { height: 4e-3, length: 10e-3 }, 1.5],
  ] as const)('E3D2: without skew a %s is as high as in the plane of the drawing', (kind, size, room) => {
    const z = 15e-3;
    const at = metAt(job({}, { kind: 'hole' }), z);
    const flaw = { kind, z, x: at, ...size } as Partial<Flaw> & Pick<Flaw, 'kind'>;
    const [space] = heights(run(job({}, flaw)));
    const [flat] = heights(run(job({ probe: single }, flaw)));
    expect(Math.abs(dB(space!.h, flat!.h))).toBeLessThan(room);
    expect(Math.abs(space!.at - flat!.at)).toBeLessThanOrEqual(1);
  });

  it('E3D3: turned by 45 degrees, a crack along the weld and one across it give the same echo', () => {
    // The part is the same after a mirror along the beam, which turns one crack into the other. A tiny height
    // difference stays: the one along the weld has the exact echo of its edges, the other the Kirchhoff one.
    const probe = { ...single, kind: 'matrix', rows: 4, rowPitch: 2e-3 } as Probe;
    const at = metAt(job({ probe, skew: 45 }, { kind: 'hole' }), 15e-3);
    const size = { x: at, z: 15e-3, height: 6e-3 };
    const scan = 60e-3;
    const top = (f: Partial<Flaw> & Pick<Flaw, 'kind'>) =>
      Math.max(...heights(run(job({ probe, skew: 45 }, f, scan))).map((v) => v.h));
    const along = top({ kind: 'crack', ...size, length: 6e-3 });
    const across = top({ kind: 'transverse', ...size, width: 6e-3 });
    expect(Math.abs(dB(along, across))).toBeLessThan(3);
  });

  it('E3D4: a small pore is found where the turned beam goes, by skew and by steering', () => {
    // Pores lie at random in a box. Without a size the box is one place.
    const NOWHERE_ELSE = { width: 0, height: 0, length: 0 };
    for (const turn of [{ skew: 10 }, { steer: 10 }, { skew: 25, steer: -8 }]) {
      const total = (turn.skew ?? 0) + (turn.steer ?? 0);
      const p = job(turn, { kind: 'porosity', z: 22e-3, count: 1, diameter: 1e-3, ...NOWHERE_ELSE }, 40e-3);
      const at = metAt(p, 22e-3);
      const list = heights(run({ ...p, flaws: [{ ...p.flaws[0]!, x: at }] }));
      const best = list.reduce((m, v, k) => (v.h > list[m]!.h ? k : m), 0);
      // The probe stands beside the pore: the way from the exit point is 22 mm x tan 50 long, turned by the skew.
      const beam = planGroup(p, p.groups[0]!).beams[0]!;
      const far = 22e-3 * Math.tan(50 * DEG) * Math.sin(total * DEG);
      // The place of the scan is where the beam would enter without steering. Steering moves that to the side.
      const c = 3240;
      const inWedge = Math.asin((Math.sin(50 * DEG) * wedge.velocity!) / c);
      const shift =
        beam.wedgePath *
        Math.sin(inWedge) *
        Math.sin((turn.steer ?? 0) * DEG) *
        Math.cos((turn.skew ?? 0) * DEG);
      const place = -20e-3 + best * 1e-3;
      expect(Math.abs(place + far + shift)).toBeLessThan(1.6e-3);
    }
  });

  it('E3D5: a disc that stands square to the beam answers less when the beam is turned', () => {
    const height = (skew: number) => {
      const p = job({ skew }, { kind: 'disc', z: 15e-3, diameter: 6e-3, angle: -50 });
      const x = metAt(p, 15e-3);
      return heights(run({ ...p, flaws: [{ ...p.flaws[0]!, x }] }))[0]!.h;
    };
    const straight = height(0);
    expect(dB(height(5), straight)).toBeLessThan(-1);
    expect(dB(height(20), straight)).toBeLessThan(-15);
  });

  it('gives one delay for each row when the beam is steered to the side', () => {
    const law = (change: Partial<Group>) => {
      const p = job(change, { kind: 'hole' });
      return rowDelays(p, p.groups[0]!, planGroup(p, p.groups[0]!), 0)!;
    };
    const still = law({});
    expect(still).toHaveLength(4);
    for (const row of still) row.forEach((d, i) => expect(d).toBeCloseTo(still[0]![i]!, 12));
    // Rows 2 mm apart: 2 mm x sin 50 x sin 10 / 3240 m/s = 82.1 ns from one to the next.
    const steered = law({ steer: 10 });
    for (let i = 0; i < 16; i++)
      expect(Math.abs(steered[1]![i]! - steered[0]![i]!) * 1e9).toBeCloseTo(82.1, 1);
    expect(law({ probe: single })).toHaveLength(1);
  });

  it('says so where the model cannot follow', () => {
    const said = (p: Project) => groupSignals(p, 0);
    expect(said(job({ steer: 5, kind: 'sector', receive: 'depth' }, { kind: 'hole' }))).not.toBe('skew');
    expect(said(job({ skew: 5, receive: 'depth' }, { kind: 'hole' }))).toBe('skew');
  });
});
