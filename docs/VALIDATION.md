# Validation

Every formula in the app, its source and the test that proves it. Planned cases for the physics are in [research/PHYSICS.md](research/PHYSICS.md).

| Formula | Source | Test | Result |
|---|---|---|---|
| Half width of a single-V weld at the scan surface: `g/2 + (t - f) tan(bevel)` | Plane geometry | 20 mm plate, 30°, gap 3 mm, root face 2 mm: 11.8923 mm by hand. `packages/core/test/project.test.ts` | within 0.0001 mm |
| Half width at a depth, same formula | Plane geometry | 6.119 mm at 10 mm depth. `packages/render/test/section.test.ts` | hit at 6.1 mm, miss at 6.2 mm |
| 1 inch = 25.4 mm | Exact, by definition | `packages/core/test/units.test.ts` | exact |
