# Phase 5 steps: rays and scan plan

Goal and checks: [../PLAN.md](../PLAN.md), phase 5.

| # | Step | Files | Proof |
|---|---|---|---|
| 1 | Groups in the project, version 3, old files converted | `packages/core/src/groups.ts`, `project.ts` | files of versions 1 and 2 open |
| 2 | Refraction, energy at interfaces, least time, TOFD times | `packages/physics/src/waves.ts`, `interface.ts`, `paths.ts`, `tofd.ts` | R01 to R24 |
| 3 | Rays from wall to wall, delay laws, beams of every technique | `trace.ts`, `law.ts`, `beams.ts` | plain search within 1 ns |
| 4 | Coverage, angle on the fusion faces, warnings | `coverage.ts`, `review.ts` | five cases by hand |
| 5 | Beams and coverage on the drawing, dragging | `packages/render/src/beams.ts`, `SectionView.tsx` | browser test, time per move |
| 6 | Panels for groups, coverage and report, 3D view, templates | `apps/web/src` | browser tests, pictures looked at |
