// @ultrasim/core: pure physics, SI units, no DOM.
export * from './units.ts';
export * from './materials/index.ts';
export * from './probe/index.ts';
export * from './geometry/flaws.ts';
export * from './focal-laws/index.ts';
export * from './ascan/index.ts';
export * from './tofd/index.ts';
export * from './fmc-tfm/index.ts';
export * from './refraction/index.ts';
export * from './refraction/interfaces.ts';
export * from './probe/piston.ts';
export * from './ascan/conventional.ts';
export * from './ascan/gates.ts';
export * from './ascan/dac.ts';
export * from './probe/rect.ts';
export * from './geometry/profile.ts';
export * from './geometry/raytrace.ts';
export * from './library/index.ts';
export * from './library/blocks.ts';
export * from './validation/cases.ts';

/** Shown on the first screen and in every export (ROADMAP.md 1). */
export const PLANNING_AID_ONLY = true;
export const CORE_VERSION = '0.1.0';
