import type { Point, Project } from '@ultrasim/core';
import {
  cropScene,
  deviceOf,
  drive,
  pictureOf,
  Wave2D,
  waveGpu,
  waveScene,
  type Mute,
  type Wave,
  type WaveField,
  type WaveGpu,
  type WaveScene,
} from '@ultrasim/physics';

/** What the screen needs to draw a run. Lengths in metres. */
export interface WaveInfo {
  nx: number;
  nz: number;
  h: number;
  origin: Point;
  dt: number;
  steps: number;
  points: number;
  angle: number;
  wave: Wave;
  /** Where it runs: a GPU, or the processor with a smaller area. */
  on: 'gpu' | 'processor';
  small: boolean;
  tooSmall: string[];
}

export type Ask =
  | { what: 'run'; project: Project; index: number; exact: boolean; field: WaveField }
  | { what: 'field'; field: WaveField }
  | { what: 'pause' | 'play' | 'stop' };

export type Answer =
  | { what: 'start'; info: WaveInfo }
  | { what: 'mute'; mute: Mute }
  | { what: 'frame'; values: Float32Array; step: number; seconds: number }
  /** Largest difference of GPU and processor on a piece of the run, as a share of the highest speed. */
  | { what: 'check'; differ: number; soft: boolean }
  | { what: 'end' };

const send = (a: Answer, move: Transferable[] = []) => postMessage(a, { transfer: move });

/** A preview plays at most this many pictures a second; an exact run goes as fast as it can. */
const PICTURES_PER_SECOND = 30;
const CHECK_SIZE = 160;

let run = 0;
let field: WaveField = 'speed';
let paused: (() => void) | null = null;
let pause = false;
let device: Promise<Awaited<ReturnType<typeof deviceOf>>> | null = null;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The GPU and the processor run the same piece round the probe; how far apart are they? */
async function check(gpu: GPUDevice, scene: WaveScene) {
  const piece = cropScene(scene, CHECK_SIZE);
  const cpu = new Wave2D(piece.grid);
  const on = await waveGpu(gpu, piece, cpu);
  const { f0, bandwidth } = scene.pulse;
  const sigma = (2 * Math.sqrt(2 * Math.log(2))) / (2 * Math.PI * bandwidth * f0);
  const steps = Math.ceil((8 * sigma) / scene.dt) + 50;
  await on.run(steps);
  for (let s = 0; s < steps; s++) {
    drive(piece, cpu);
    cpu.step();
  }
  const got = await on.speeds();
  on.destroy();
  const n = cpu.nx * cpu.nz;
  let [top, differ] = [0, 0];
  for (let k = 0; k < n; k++) {
    const [a, b] = [cpu.vx[k] as number, cpu.vz[k] as number];
    top = Math.max(top, Math.abs(a), Math.abs(b));
    differ = Math.max(differ, Math.abs(a - (got[k] as number)), Math.abs(b - (got[n + k] as number)));
  }
  return top > 0 ? differ / top : 1;
}

async function start(project: Project, index: number, exact: boolean) {
  const mine = ++run;
  pause = false;
  device ??= deviceOf().catch(() => null);
  const got = await device;
  // A GPU made in software is slower than the processor: it is only checked.
  const fast = got && !got.soft ? got.device : null;
  const scene = waveScene(project, index, { exact, gpu: !!fast });
  if (typeof scene === 'string') return send({ what: 'mute', mute: scene });
  const { grid, h, origin, dt, steps, points, angle, wave, small, tooSmall } = scene;
  send({
    what: 'start',
    info: {
      nx: grid.nx,
      nz: grid.nz,
      h,
      origin,
      dt,
      steps,
      points,
      angle,
      wave,
      small,
      tooSmall,
      on: fast ? 'gpu' : 'processor',
    },
  });
  if (got) send({ what: 'check', differ: await check(got.device, scene), soft: got.soft });
  if (mine !== run) return;
  const cpu = new Wave2D(grid);
  const gpu: WaveGpu | null = fast ? await waveGpu(fast, scene, cpu) : null;
  const began = performance.now();
  let done = 0;
  let due = began;
  try {
    while (done < steps && mine === run) {
      if (pause) await new Promise<void>((go) => (paused = go));
      if (mine !== run) break;
      const now = Math.min(scene.every, steps - done);
      if (gpu) await gpu.run(now);
      else
        for (let s = 0; s < now; s++) {
          drive(scene, cpu);
          cpu.step();
        }
      done += now;
      const values = gpu ? await gpu.picture(field) : pictureOf(cpu, field);
      send({ what: 'frame', values, step: done, seconds: (performance.now() - began) / 1000 }, [
        values.buffer,
      ]);
      // A steady beat: a picture that was late is made up for, up to a tenth of a second.
      const clock = performance.now();
      due = Math.max(due + 1000 / PICTURES_PER_SECOND, clock - 100);
      // Also lets the messages in: pause, stop, another field.
      await wait(exact ? 0 : Math.max(0, due - clock));
    }
  } finally {
    gpu?.destroy();
  }
  if (mine === run) send({ what: 'end' });
}

onmessage = ({ data }: MessageEvent<Ask>) => {
  if (data.what === 'run') {
    field = data.field;
    paused?.();
    paused = null;
    void start(data.project, data.index, data.exact);
  } else if (data.what === 'field') field = data.field;
  else if (data.what === 'pause') pause = true;
  else {
    pause = false;
    if (data.what === 'stop') run++;
    paused?.();
    paused = null;
  }
};
