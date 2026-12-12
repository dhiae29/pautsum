// Synthesizes conventional A-scans off the main thread.
import { conventionalAScan, type ConventionalSetup } from '@ultrasim/core';

export interface UtReply { data: Float32Array; dt: number; nearField: number }

self.onmessage = (e: MessageEvent<ConventionalSetup>) => {
  const r = conventionalAScan(e.data);
  const reply: UtReply = { data: r.trace.data, dt: r.trace.dt, nearField: r.nearField };
  (self as unknown as Worker).postMessage(reply, [r.trace.data.buffer]);
};
