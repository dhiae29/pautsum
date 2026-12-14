# Phase 4 steps: geometry and libraries

Goal and checks: [../PLAN.md](../PLAN.md), phase 4.

| # | Step | Files | Proof |
|---|---|---|---|
| 1 | Closed outlines of lines and arcs; every edge has a role | `packages/core/src/geometry.ts` | cut, hit, area and crossing tests |
| 2 | Butt joints: ten bevels on plate, pipe (girth, long), taper, counterbore | `butt.ts` | 20 sets of values per bevel, areas by hand |
| 3 | Corner joints: T, Y, K, fillet, nozzle set-on and set-in | `corner.ts` | same |
| 4 | Parts without weld: shaft, bolt, stud, flange, forging | `solids.ts` | same |
| 5 | Project version 2, old files converted, reasons in words | `project.ts` | version 1 file opens |
| 6 | DXF import with our own small reader (dxf-parser is from 2021) | `dxf.ts` | lines, arcs, polylines; refuses the rest by name |
| 7 | Materials, probes, wedges: schemas and records with source and date | `library/` | every record is checked; incomplete ones are marked |
| 8 | Library window: search, filter, editor, CSV and JSON | `apps/web/src/library` | browser tests, 2,000 records in 50 ms |
| 9 | Refraction check of the one complete public wedge | `packages/core/test` | nominal angle or the difference written down |

Each metal piece is its own closed outline. Where weld and plate touch, both have an edge with the role `fusion`; sound passes it. All other edges are free surfaces. So an open root or an unwelded foot stays a reflector in phase 5.
