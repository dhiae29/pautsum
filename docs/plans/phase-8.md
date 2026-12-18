# Phase 8 steps: full wave

Goal and checks: [../PLAN.md](../PLAN.md), phase 8. Formulas: [../research/PHYSICS.md](../research/PHYSICS.md), section 10.

| # | Step | Files | Proof |
|---|---|---|---|
| 1 | Solver: 2D, P and SV, staggered grid, second order. Metal, water and empty cells with averaged coefficients, so edges, holes and cracks are free surfaces. Absorbing edges (CPML) | `packages/physics/src/wave.ts` | W02, W05, W06, W09, W10 |
| 2 | The grid of a project: section of the part, flaws as empty cells, the probe of the active group as a moving load on the surface | `waveScene.ts` | the outline drawn from the grid matches the section |
| 3 | Runs on a worker, picture by picture, with progress and stop | `apps/web/src/wave.worker.ts` | browser test |
| 4 | The same steps on the GPU, checked against the worker | `waveGpu.ts` | agree within 0.1 % of the highest value |
| 5 | Screen: play, pause, step, preview or exact, which field (speed, L part, T part), model name | `apps/web/src/WavePanel.tsx` | pictures looked at |

## Decided

- Second order everywhere (as the test solver that already passes W02, W07, W11). PHYSICS.md 10 chose fourth order inside; that waits. Preview 10 points per shear wavelength at f0, exact 15.
- A wedge is not put in the grid. The probe is a load on the surface that moves along at the speed set by the beam angle in the metal (Snell). It makes the same L and T waves in the metal as the wedge does.
- 2D: waves fade as 1 / sqrt(r), not 1 / r. The page says so.
