// Runs the validation cases off the main thread (ROADMAP.md 2: heavy maths never on the main thread).
import { runAll } from '@ultrasim/core';

self.onmessage = () => {
  const rows = runAll().map(({ id, model, title, reference, tolerance, phase, result, ms }) => ({ id, model, title, reference, tolerance, phase, result, ms }));
  (self as unknown as Worker).postMessage(rows);
};
