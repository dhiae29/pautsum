import { fromTemplate, metalAt, newFlaw, sectionOf, type Project } from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import { drive, pictureOf, Wave2D, waveScene, type WaveScene } from '../src/index.ts';

vi.setConfig({ testTimeout: 120_000 });

const plate = fromTemplate('plate', 'T');
const sceneOf = (p: Project) => waveScene(p, 0, { exact: false, gpu: false }) as WaveScene;

it('the grid is the section: metal where the drawing has metal, a hole as empty cells', () => {
  const s = sceneOf(plate);
  const { nx, nz, cells } = s.grid;
  expect(s.points).toBe(10);
  expect(s.h).toBeCloseTo(
    (plate.material.cT as number) / (plate.groups[0]?.probe?.frequency as number) / 10,
    12,
  );
  expect([nx * s.h, nz * s.h]).toEqual([expect.closeTo(30e-3, 4), expect.closeTo(25e-3, 4)]);
  const section = sectionOf(plate);
  let wrong = 0;
  for (let j = 0; j < nz; j += 7)
    for (let i = 0; i < nx; i += 7)
      if (!!metalAt(section, [s.origin[0] + i * s.h, s.origin[1] + j * s.h]) !== !!cells[j * nx + i]) wrong++;
  expect(wrong).toBe(0);
  expect(s.load.k.length).toBeGreaterThan(10);

  // A 2 mm hole 10 mm under the probe.
  const at = [s.origin[0] + nx * s.h * 0.5, 10e-3] as const;
  const hole = { ...newFlaw(plate, 'hole', 'H'), x: at[0], z: at[1], diameter: 2e-3 };
  const withHole = sceneOf({ ...plate, flaws: [hole] });
  let gone = 0;
  withHole.grid.cells.forEach((v, k) => (gone += (cells[k] as number) - v));
  expect(gone * s.h * s.h).toBeCloseTo(Math.PI * 1e-6, 7);
  expect(withHole.tooSmall).toEqual([]);
  const tiny = sceneOf({ ...plate, flaws: [{ ...hole, diameter: s.h }] });
  expect(tiny.tooSmall).toEqual(['H']);
});

it('the beam goes into the metal at the angle of the plan, as a T wave', () => {
  const s = sceneOf(plate);
  const wave = new Wave2D(s.grid);
  // Until the middle of the pulse is about 8 mm down the beam.
  const sigma = (2 * Math.sqrt(2 * Math.log(2))) / (2 * Math.PI * s.pulse.bandwidth * s.pulse.f0);
  const end = 4 * sigma + 8e-3 / (plate.material.cT as number) + Math.max(...s.load.delay);
  while (wave.steps * s.dt < end) {
    drive(s, wave);
    wave.step();
  }
  const t = pictureOf(wave, 'T');
  const l = pictureOf(wave, 'L');
  const { nx, nz } = s.grid;
  // The middle of the push: its heaviest cell.
  const most = s.load.weight.indexOf(Math.max(...s.load.weight));
  const entry = s.load.k[most] as number;
  const [ei, ej] = [entry % nx, Math.floor(entry / nx)];
  let [sx, sz, sum, sumL] = [0, 0, 0, 0];
  // Below the surface waves: from 3 mm down.
  for (let j = ej + Math.round(3e-3 / s.h); j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const e = (t[j * nx + i] as number) ** 2;
      sx += e * (i - ei);
      sz += e * (j - ej);
      sum += e;
      sumL += (l[j * nx + i] as number) ** 2;
    }
  const angle = (Math.atan2(sx / sum, sz / sum) * 180) / Math.PI;
  expect(Math.abs(angle - s.angle)).toBeLessThan(3);
  expect(s.wave).toBe('T');
  // Past the first critical angle the push makes almost no L wave. For the same size, the divergence of an L wave
  // is cT / cL of the curl of a T wave.
  const cL = plate.material.cL as number;
  const cT = plate.material.cT as number;
  expect((sumL / sum) * (cL / cT) ** 2).toBeLessThan(0.01);
});
