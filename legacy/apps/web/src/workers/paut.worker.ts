// Synthesizes every beam of a phased-array scan off the main thread.
import { pautScan, type ArraySetup, type BeamSpec, type PautScan } from '@ultrasim/core';

export interface PautRequest { setup: ArraySetup; beams: BeamSpec[]; range: number }

self.onmessage = (e: MessageEvent<PautRequest>) => {
  const r: PautScan = pautScan(e.data.setup, e.data.beams, e.data.range);
  (self as unknown as Worker).postMessage(r, [r.env.buffer]);
};
