import { describe, it, expect } from 'vitest';
import { CASES } from '../src/index.ts';

describe('validation cases', () => {
  for (const c of CASES) {
    const name = `${c.model}: ${c.title} (${c.tolerance})`;
    if (c.phase !== undefined) {
      it.todo(`${name}: planned for Phase ${c.phase}`);
      continue;
    }
    it(name, () => {
      const r = c.run();
      expect(r.status, `measured ${r.measured}, expected ${r.expected}`).toBe('pass');
    }, 60_000);
  }
});
