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
