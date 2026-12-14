# Phase 3 steps: foundation

Goal and checks: [../PLAN.md](../PLAN.md), phase 3. Design: 1 Workbench, typing on the drawing from 2, tablet layout from 3.

| # | Step | Files | Proof |
|---|---|---|---|
| 1 | Move the old app into `legacy/` as one complete project, with its one-file build | `legacy/` | opens from disk, its own tests still run |
| 2 | Skeleton: npm workspaces, TypeScript strict, lint with import rules, Prettier, CI | root, `packages/*`, `apps/web` | `npm run check` |
| 3 | Units: `parseLength(text, unit)`, `formatLength(metres, unit)` | `packages/core/src/units.ts` | unit tests: `1/2"`, `12,5`, `3 1/8 in`, Arabic digits, wrong text |
| 4 | Project: schema version 1, limits, `readProject(text)` with a reason for every refusal | `packages/core/src/project.ts` | unit tests: round trip, broken, newer version, value out of limits, too large |
| 5 | Outline of a plate with a single-V weld, so the first view is real | `packages/core/src/weld.ts` | hand-checked points |
| 6 | Link: `encodeLink(project)`, `decodeLink(text)` with a size limit | `packages/core/src/link.ts` | round trip, damaged link, unpack bomb |
| 7 | Store with undo: one drag is one step | `apps/web/src/store.ts` | 40 changes, 40 undo, 40 redo |
| 8 | Section drawing with dimensions you can type on | `packages/render`, `apps/web/src/views` | browser tests |
| 9 | Window: dockable panels, saved layout, command palette, properties, checks | `apps/web/src` | browser tests, axe |
| 10 | Projects on this computer (IndexedDB), file open and save | `apps/web/src/projects.ts` | browser tests |
| 11 | Tablet layout; view-only phone layout; right-to-left | `apps/web/src/Compact.tsx` | browser tests at three sizes |
| 12 | Offline, content security policy | `apps/web/vite.config.ts` | browser test without network |

Left for later phases on purpose: all other shapes and the libraries (4), beams (5), every picture of echoes (6).
