// Full matrix capture and total focusing off the main thread. Reports how long it took on this device.
import { tfmScan, type ArraySetup, type Grid } from '@ultrasim/core';

export interface TfmRequest { setup: ArraySetup; grid: Grid }
export interface TfmReply { img: Float32Array; grid: Grid; peak: number; ms: number }

self.onmessage = (e: MessageEvent<TfmRequest>) => {
  const t = performance.now(), img = tfmScan(e.data.setup, e.data.grid);
  const reply: TfmReply = { img, grid: e.data.grid, peak: img.reduce((m, v) => Math.max(m, v), 0), ms: performance.now() - t };
  (self as unknown as Worker).postMessage(reply, [img.buffer]);
};
