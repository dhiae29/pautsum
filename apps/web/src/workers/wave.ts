import type { Project } from '@ultrasim/core';
import type { Mute, WaveField } from '@ultrasim/physics';
import { create } from 'zustand';
import type { Answer, Ask, WaveInfo } from './wave.worker.ts';

export type WaveState = 'idle' | 'running' | 'paused' | 'done' | Mute | 'failed';

interface Waves {
  state: WaveState;
  exact: boolean;
  field: WaveField;
  info: WaveInfo | null;
  /** The newest picture, and the highest value of this field so far in the run. */
  frame: { values: Float32Array; step: number; seconds: number } | null;
  top: number;
  check: { differ: number; soft: boolean } | null;
  /** What the run was made from: when the project changes, it is old. */
  key: string;
}
export const useWaves = create<Waves>()(() => ({
  state: 'idle',
  exact: false,
  field: 'speed',
  info: null,
  frame: null,
  top: 0,
  check: null,
  key: '',
}));

/** All a run depends on. */
export const waveKey = (project: Project, index: number) =>
  JSON.stringify([
    project.part,
    project.weld,
    project.clad,
    project.material,
    project.flaws,
    project.groups[index],
  ]);

let worker: Worker | null = null;
const tell = (ask: Ask) => worker?.postMessage(ask);

function workerOf() {
  if (worker) return worker;
  const w = new Worker(new URL('./wave.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }: MessageEvent<Answer>) => {
    if (data.what === 'start') useWaves.setState({ info: data.info, state: 'running' });
    else if (data.what === 'mute') useWaves.setState({ state: data.mute });
    else if (data.what === 'check') useWaves.setState({ check: { differ: data.differ, soft: data.soft } });
    else if (data.what === 'end') useWaves.setState({ state: 'done' });
    else {
      let top = useWaves.getState().top;
      for (let k = 0; k < data.values.length; k++) top = Math.max(top, Math.abs(data.values[k] as number));
      const { values, step, seconds } = data;
      useWaves.setState({ frame: { values, step, seconds }, top });
    }
  };
  w.onerror = () => {
    w.terminate();
    worker = null;
    useWaves.setState({ state: 'failed' });
  };
  return (worker = w);
}

export function runWave(project: Project, index: number, exact: boolean) {
  const { field } = useWaves.getState();
  useWaves.setState({
    state: 'running',
    exact,
    frame: null,
    top: 0,
    info: null,
    check: null,
    key: waveKey(project, index),
  });
  workerOf().postMessage({ what: 'run', project, index, exact, field } satisfies Ask);
}

export function setWaveField(field: WaveField) {
  useWaves.setState({ field, top: 0 });
  tell({ what: 'field', field });
}

export function pauseWave(pause: boolean) {
  useWaves.setState({ state: pause ? 'paused' : 'running' });
  tell({ what: pause ? 'pause' : 'play' });
}

export function stopWave() {
  tell({ what: 'stop' });
  useWaves.setState({ state: 'idle', frame: null, info: null, check: null, top: 0 });
}
