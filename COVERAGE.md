# Library coverage

What the library holds, and how complete each record is. Data lives in
[packages/core/src/library/library.json](packages/core/src/library/library.json) (probes, wedges) and
[packages/core/src/library/blocks.ts](packages/core/src/library/blocks.ts) (blocks). `npm test` runs the
checker; it fails on errors and lists warnings.

Status: **generic** = parametric, no datasheet. **seed** = from a public page, some values missing.
**needs-geometry** = identity known, geometry missing. **partial** = some features modelled.
**planned** = not usable yet.

## Probes and wedges

| Record | Kind | Status | Missing values | Source checked |
|---|---|---|---|---|
| generic-straight-5MHz-D10 | contact | generic | none | 2026-12-11 |
| generic-angle-4MHz-8x9-S60 | angle | generic | none | 2026-12-11 |
| generic-angle-2MHz-20x22-S45 | angle | generic | none | 2026-12-11 |
| evident-5L64-A32 | linear array | seed | bandwidth, element width | 2026-12-10 |
| evident-SA32-N55S | wedge | needs-geometry | wedge material, wedge angle, exit point, first-element height | 2026-12-10 |

| Manufacturer (roadmap priority) | Contact | Angle | Linear array | Wedges |
|---|---|---|---|---|
| Evident | 0 | 0 | 1 (seed) | 1 (needs geometry) |
| Sonatest | 0 | 0 | 0 | 0 |
| Waygate / Baker Hughes | 0 | 0 | 0 | 0 |

## Blocks

| Block | Status | Modelled | Missing (null) | Sources |
|---|---|---|---|---|
| V1 (ISO 2400) | partial | 300 × 100 outline, R100 end (centre at 200 mm assumed) | positions of both holes, slots, insert and the 85/91/100 mm sections; insert length. Sizes known: holes (small 1.5 or 3.0 mm), slots 6.0 × 2.0 and R25 1.5 × 3.0 | Sonatest, Fidgeon, NDE Tech, ndtmachine, Evident (see blocks.ts) |
| V2 (ISO 7963) | planned | nothing | centre position and which ends the radii form; hole position. Known: 75 × 43, 12.5/20/25 thick, R25/R50 same centre, hole 1.5 or 5 mm, scales 35–75° | Sonatest, Fidgeon, NDE Flaw, iso.org |
| Step wedge 5–25 mm | generic | all | none | none (parametric) |
| Plate | generic | all | none | none (parametric) |

## Materials added from block data

| Material | Status | Missing |
|---|---|---|
| block-steel-iso7963 (5920 / 3255 m/s) | velocities from user notes citing ISO 7963:2006, not yet checked by us | density, attenuation, grain |

## How to add a record

1. Copy the closest record and change the `id`.
2. Type only values printed on a public datasheet. Leave anything else `null`; never estimate.
3. Set `source` to the page URL and `checked` to today's date.
4. Run `npm test`. The `library-check` case must pass.
