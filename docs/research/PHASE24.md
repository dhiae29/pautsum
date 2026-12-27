# Phase 24: seven topics, a small test each, then yes or no

Date: 2026-12-23. The tests are in `packages/physics/test/research.test.ts`. What was built from them since is listed at the end. The last word on each topic is the owner's.

| Topic | Small test, and against what | Result | Answer |
|---|---|---|---|
| 3D beam field, skewed and matrix probes | Sum of point sources over the face. Round probe against the closed form on its axis (O'Neil 1949). 16 x 16 matrix steered to 30° with 20° skew | Within 0.005 of the closed form. Peak within 1° of both angles | **Yes, next.** First the beam field alone, then echoes of flaws |
| Coarse-grain welds | Speeds and beam bending in one even grain direction, from the constants of type 308 steel in Connolly's thesis | Agrees with the closed forms. Shear beams bend up to 50°, longitudinal beams up to 21° | **Yes for a lesson** on beam bending. **No for signals**: the grain map of a real weld is not known, and the grain noise has no source we can check |
| 3D full wave | Elastic grid of 72 cells each way. An explosion must run at the longitudinal speed and fall as 1/r | Time and height agree within 5 % | **No.** See the count below |
| STL | Read a binary file and cut it with a plane. Round bar of 64 sides, made by us | Outline closed, area right to 0.001 mm² | **Yes.** Read a part, cut it, use the outline as the drawing import does |
| STEP | Size and licence of the readers, no test run | `occt-import-js` 11.6 MB unpacked, `opencascade.js` 66.7 MB, both LGPL-2.1, last changed in 2024 and 2023 | **No.** Save the part as STL or DXF instead |
| POD | Fit of found and missed (logistic) against published numbers of the 1989 O-ring data | All five numbers agree: 15.04, -0.2322, both errors, deviance 20.32 | **Yes as a calculator** for readings that the user types. **No POD from our simulation**: it knows no inspector, no couplant and no noise |
| HTHA | Speed ratio of steel with open round microcracks (Budiansky and O'Connell 1976), against the published 0.55 for sound and 0.59 for far gone | Our model reaches 0.55 at crack density 0.016 and 0.59 at 0.163 | **Yes for a lesson** on the speed ratio. **No for signals**: no public sizes and numbers of cracks for each stage |
| Guided waves | Rayleigh-Lamb equations against four exact limits: thin plate, bending, Lamé wave, Rayleigh wave | All four agree within 0.5 % | **Yes for speed curves** of a plate. **No for signals and EMAT**: a model of its own, far from weld inspection |

## Why 3D full wave is a no

A plate piece of 60 x 40 x 20 mm at 5 MHz shear (wavelength 0.648 mm) with 8 cells in a wavelength needs 741 x 494 x 247 = 90 million cells. With nine numbers of 4 bytes that is 3.3 GB. A browser tab does not get that for sure, and the small test ran on one processor core in the order of ten million cell steps a second: one shot of about 2000 steps would take hours. The 2D full wave stays, and the 3D beam field gives the part that inspectors need.

## Not proven

- The sources were read in parts, through a reader. The formula of Budiansky and O'Connell is written from memory; only its start was compared, not the paper.
- For the bending angles of 50° and 21° no published value was found to set beside them.
- The 3D beam test is for one material without a wedge. The way through a wedge in 3D is still to be compared with something.
- The STL test uses a mesh of ours, not a file from a CAD program.

## Order, if the owner agrees

1. 3D beam field of matrix and skewed probes. The owner agreed on 2026-12-23. Built: the field (window "Beam in space"), and echoes of flaws.
2. STL. The owner agreed on 2026-12-25. Built: `packages/core/src/stl.ts`.
3. POD calculator. Agreed and built the same day: `packages/physics/src/training/pod.ts`.
4. Lessons: beam bending in coarse grain, speed ratio for HTHA, speeds of plate waves. Agreed and built the same day: `packages/physics/src/training/plateWaves.ts`.
