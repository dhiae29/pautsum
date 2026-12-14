# Validation

Every formula in the app, its source and the test that proves it. Planned cases for the physics are in [research/PHYSICS.md](research/PHYSICS.md).

| Formula | Source | Test | Result |
|---|---|---|---|
| Half width of a single-V weld at the scan surface: `g/2 + (t - f) tan(bevel)` | Plane geometry | 20 mm plate, 30°, gap 3 mm, root face 2 mm: 11.8923 mm by hand. `packages/core/test/project.test.ts` | within 0.0001 mm |
| Half width at a depth, same formula | Plane geometry | 6.119 mm at 10 mm depth. `packages/render/test/section.test.ts` | hit at 6.1 mm, miss at 6.2 mm |
| Weld area of ten butt preparations and two corner welds: sums of triangles, rectangles and circle sectors | Plane geometry | Plate 20 mm, by hand in `packages/core/test/section.test.ts` | within 0.000001 mm² |
| Cap: circle segment `r² (a - sin a cos a)` on the width of the weld | Plane geometry | 2 mm cap on a 30° single V, same file | within 0.000001 mm² |
| Thread depth `5/8 · √3/2 · pitch` | Basic profile, ISO 68-1 | M48 x 5: 2.70633 mm | within 0.00001 mm |
| Refraction `sin b = cT / cWedge · sin a` | Snell's law | 5L16-A1 on SA1-N60S: 39° at 2330 m/s into 3240 m/s gives 61.06°. The maker prints 60° as nominal. The difference, 1.06°, is written down, not corrected: the speed in the maker's steel is not given | `packages/core/test/library.test.ts` |
| 1 inch = 25.4 mm | Exact, by definition | `packages/core/test/units.test.ts` | exact |

## Rays and scan plan (phase 5, model level 1)

Case numbers are those of [research/PHYSICS.md](research/PHYSICS.md). Tests are in `packages/physics/test`.

| Formula | Source | Test | Result |
|---|---|---|---|
| Critical angles `asin(c1 / c2)` | Snell's law | R01 to R04: Rexolite to steel 23.251° and 46.162° | within 0.0005° |
| Wedge angle for a wanted angle | Snell's law | R05: 45°, 60° and 70° shear | as printed in PHYSICS.md |
| Energy at an interface, liquid or bonded, four waves | PHYSICS.md 2 | R06 to R12 | within 0.000005 |
| No energy is lost at an interface | Energy law | R13: every wave, 0 to 89° | within 1e-9 |
| Delay of one steering step; focus; through a wedge; into a cylinder | Geometry, Fermat | R14 to R17 | within 0.1 ns |
| Least time through several layers | Fermat | R18, R19: 12 published test values of arim | within 0.005 % |
| TOFD: distance, lateral wave, tip, back wall, depth from time, probe not centred | PHYSICS.md 8 | R20 to R23 | within 0.0001 µs |
| TOFD dead zones under the surface and over the back wall | PHYSICS.md 8 | By hand, 25 mm wall: 8.352 mm, and 23.151 mm deep | within 0.005 mm |
| Grating lobe `sin b = sin a - wavelength / pitch` | PHYSICS.md 5 | R24: 3.389° | within 0.0005° |
| Near field, round and rectangular; beam spread | PHYSICS.md 4 | By hand | within 0.0005 |
| Delay laws of whole groups, flat and curved | Plain search along the surface, 4,000 places and finer | `trace.test.ts`, `beams.test.ts` | within 1 ns |
| Legs, mode change at a wall, beam in a pipe | Snell's law, sine rule | `trace.test.ts` | within 0.0005° |
| Coverage of the weld | Areas by hand | Five cases in `beams.test.ts` | within 1 percentage point |
| Angle on the fusion face | Plane geometry | 45° beam and 30° bevel, same file | within 0.000001° |
| Distance of tandem probes `2 (T - d) tan a` | Plane geometry | Same file | within 0.000001 mm |

Not validated, our own rules: the width of a beam in the coverage sum (near field size, then -6 dB spread), and the limit of -15 dB for the warning about a grating lobe. See decisions 45 and 48.
