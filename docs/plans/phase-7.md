# Phase 7 steps: element data and TFM

Goal and checks: [../PLAN.md](../PLAN.md), phase 7. Formulas: [../research/PHYSICS.md](../research/PHYSICS.md), section 9.

| # | Step | Files | Proof |
|---|---|---|---|
| 1 | A group of the kind TFM: path set, frame, pixel size. Limit of the grid check. Project version 5, old files converted | `packages/core/src/groups.ts`, `fields.ts`, `project.ts` | files of versions 1 to 4 open |
| 2 | Echoes that change wave at a hole, a face and a tip | `packages/physics/src/scatter.ts`, `echo.ts` | reciprocity, and a hole against a ring of small faces |
| 3 | Element data: what each element hears from each other one, all waves, up to one skip on each way | `elements.ts` | same beam as the UT groups when the elements are added with their delays |
| 4 | Picture per path set on the processor | `tfm.ts` | S20, S21 |
| 5 | The same sum on the GPU (WebGPU), with the processor when there is none | `tfmGpu.ts` | both agree within 0.1 %; time |
| 6 | Sensitivity map, sharpness map, grid check | `tfmMaps.ts` | map against real pictures of flaws; grid check against a grid moved step by step |
| 7 | Screen: path sets with a small drawing, picture, maps, grid check, set-up A beside B | `apps/web/src/TfmPanel.tsx`, `tfm.ts`, `tfm.worker.ts` | browser tests, pictures looked at |
| 8 | A real recording | `packages/physics/test/` | S23 |

## Decided

- The 21 path sets are lists of legs. Names are made from them only for the screen.
- Element data holds one half of all pairs. The other half is the same (reciprocity).
- Arrival times are worked out at places 0.5 mm apart or closer, and drawn as straight lines between them.
- 80 % of the screen is the reference hole at the place in the frame where this path set sees it best.
