# Phase 6 steps: beam and signals

Goal and checks: [../PLAN.md](../PLAN.md), phase 6.

| # | Step | Files | Proof |
|---|---|---|---|
| 1 | Flaws, gates, gain and reference in the project, version 4, old files converted | `packages/core/src/flaws.ts`, `fields.ts`, `project.ts` | files of versions 1 to 3 open |
| 2 | Echo of a hole, a face, a crack tip and a disc | `packages/physics/src/scatter.ts` | S01 to S15, S25 |
| 3 | Sound of a probe at a point, through a wedge and after walls | `fan.ts`, `field.ts`, `probe.ts` | B03, B04, B07, B08 |
| 4 | Small full-wave solver, only for tests | `packages/physics/test/fullwave.ts` | W02, W07, W11 |
| 5 | Lateral wave | `lateral.ts` | against step 4 |
| 6 | Whole chain: echoes of all beams, walls and flaws | `echo.ts`, `signals.ts` | hand formulas, published curve |
| 7 | Screen of the instrument: gain, TCG, noise, gates, scans, 6 dB drop | `views.ts` | `signals.test.ts` |
| 8 | Sound of one beam for the drawing | `spot.ts` | near field, edges |
| 9 | Flaws and Signals on the screen | `packages/render/src/scans.ts`, `apps/web/src/FlawPanels.tsx`, `SignalsPanel.tsx`, `scanPlots.tsx`, `signals.ts`, `signals.worker.ts` | browser tests, pictures looked at |
