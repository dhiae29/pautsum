# Audit before the rebuild (Phase 0)

Date: 2026-12-13/14. Audited version: commit `80d3417`, tagged `legacy-v1`. The earlier `AUDIT.md` in the root folder covers
only the first prototype and is kept as history.

How it was done: every source file, test and note was read; the git history was read; all tests were run; every screen was
opened in Edge and photographed ([screens](audit/screens/)); extra physics and speed checks were run on the code itself.

## Summary in 10 lines

1. The goal was a free UT, PAUT, TOFD and TFM simulator with all probes, welds and shapes. What exists is a small calculator with four pages.
2. It is stable: 108 unit tests and 64 browser tests pass, and it works offline in three languages.
3. The timing maths is right. Echo strength is not: the numbers behind it are mostly chosen by hand.
4. Flaws are too simple: no tilt, no skew, no lack of fusion, no porosity cluster, no slag. The UT page has no cracks.
5. There are no welds, pipes, nozzles, shafts or bolts, so it cannot make a scan plan.
6. The library is almost empty: 3 generic probes, 1 real array with missing values, 1 wedge without dimensions.
7. The design is a long web form (3,800 pixels on PAUT). It does not look or work like inspection software.
8. Some things got worse than the first prototype: no B-scan, and no dragging of probe and flaws.
9. It is slow for real work: 50 s for a 64-element, 512 × 512 pixel, two-leg TFM image. The graphics card is not used.
10. Keep the tested formulas, the validation cases, the sourced data and the translations. Rebuild the rest.

## 1. What was asked for

From the first message, ROADMAP.md, DECISIONS.md and the rebuild brief:

- Simulate ultrasonic waves and echoes in metals for UT, PAUT, TOFD and TFM.
- Be free and usable by inspectors worldwide, against the high price of commercial tools.
- Have a full library: all probes and wedges on the market, all beam types, all weld types and component shapes (plates,
  pipes, nozzles, large axles and shafts, bolting, and more).
- Planning and training aid only: never an accept or reject decision.

## 2. What exists and works

| Area | State |
|---|---|
| UT page | Straight and angle probe, plate, step wedge, part of the V1 block; side-drilled and flat-bottom holes; A-scan, gates A and B, DAC/TCG; save and load of the set-up |
| TOFD page | PCS, dead zones, A-scan, D-scan, hyperbola cursor, off-centre error, shadowing of lateral wave and back wall |
| PAUT page | Linear array on a wedge, in contact or through water; sector and linear scan; focusing; one gate; beam map; grating-lobe warning; second leg |
| TFM page | Same set-up; image with one wave type, spot size, cost |
| Validation page | 61 cases pass, 0 fail, 2 planned (V2 block, comparison with arim) |
| Other | Dark and light theme, mm and inch, English, French, Arabic (right to left), offline, one-file version |

Tests on 2026-12-13: 108 unit tests pass (2 planned), 64 browser tests pass (desktop and phone profile).

Check of the numbers in the brief: Rexolite 2337 m/s into steel 5920 / 3240 m/s gives critical angles 23.251° and 46.162°
(brief: 23.25° and 46.16°).

## 3. What is wrong

### 3.1 Physics

| Problem | Evidence | Effect on an inspector |
|---|---|---|
| Echo strengths are chosen by hand | `geometry/flaws.ts`: hole 1, pore 0.45, crack tip 0.35, crack face 0.12, corner 1.1 | No amplitude can be trusted, so no real gain, TCG or −6 dB exercise |
| A crack is five points that radiate the same in all directions | Same file | A crack seen square-on and one seen edge-on look alike. That is the main thing a scan plan must show |
| No tilt, no skew | The flaw record has no such fields | Lack of fusion on a bevel cannot be modelled |
| TOFD levels are wrong | With the page's own probe, the crack tip is 1.12, 0.52, 0.26 and 0.13 for 12, 25, 50 and 100 mm walls, while the back wall stays at 0.53 and the lateral wave at 0.50 | A tip louder than the back wall would be rejected at sight |
| No mode conversion in the part | Only one wave type is followed | No 30-70-70, no creeping wave, no false echoes to learn from |
| Beam model is 2D and uses one wave type | No passive axis | Elevation focus, matrix and dual probes are impossible |
| UT near field is flat | Amplitude inside the near field is held at its value at N | Near-field effects are hidden |
| Signals are too clean | No initial pulse, no wedge echoes; no grain noise in PAUT and TFM | Does not look like a real screen |
| Material data is weak | Most values are marked "unverified"; attenuation scales with guessed laws | Results in stainless and cast iron mean little |

### 3.2 Missing features

- Welds: every bevel, root, cap, hi-lo, HAZ, coverage %, bevel angle check.
- Components: pipe, nozzle, T/K/Y, fillet, shaft, bolt, flange, curved surface. Only a plate, a step wedge and part of V1.
- Probes: matrix, dual linear, dual matrix, dual element, curved, annular; pitch-catch, tandem, compound scans, several groups.
- Views: 3D, top, side; B, C, D and E scans for PAUT; half-skip and mode-converted TFM views; sensitivity map; point-spread map.
- Tools: undo, projects (only UT settings can be saved), share link, reports, focal-law export, measuring tools, sizing tools for arrays.
- Training mode and full-wave animation.

### 3.3 Design

| Finding | Severity | Where |
|---|---|---|
| The page is one long form: 3,803 px on PAUT, 3,697 on TFM, 3,069 on UT, 2,982 on TOFD, on a 900 px screen. Changing a flaw and seeing its echo need scrolling | Critical | [PAUT](audit/screens/desktop-dark-paut-full.png) |
| More than half of the page is empty: the image stops at one third of the height | Critical | same |
| The S-scan is nearly invisible. The sector itself is not drawn, and the echoes are dark blue on black | Critical | [PAUT](audit/screens/desktop-dark-paut.png) |
| Nothing can be dragged; every change is typed | Critical | all |
| All fields have the same weight: wedge material looks as important as beam angle | Moderate | all |
| A range hint under every field doubles the height of the form | Moderate | all |
| Values are not rounded: "78.9427 mm", "16.1449 µs" | Moderate | PAUT, TOFD |
| Depth labels 0 and 5 overlap on the D-scan | Minor | [TOFD](audit/screens/desktop-dark-tofd-full.png) |
| The footer says version 0.1.0; the changelog is at 0.7.0 | Minor | all |
| On a phone, the probe settings start more than three screens down | Moderate | [phone](audit/screens/phone-dark-paut.png) |

What the design does well: clear safety notice, good contrast, visible keyboard focus, image descriptions, real right-to-left layout, no sideways scrolling.

### 3.4 Code and technology

- The libraries are current versions (TypeScript 6, Vite 8, Preact 11). What is dated is the structure, not the versions.
- Each page is one large component with its own state. There is no common project, so undo, saving and linked views cannot be added cleanly.
- UT, TOFD and the arrays each have their own flaw and echo code. There is no shared wave model.
- Two A-scan engines (`ascan/index.ts` and `ascan/conventional.ts`) and two focal-law functions (`focalLaw` and `refractedLaw`) overlap.
- Many lines are very dense and hard to read.
- Only the UT set-up file is checked when loaded; there is no common data format.

### 3.5 Speed

Measured on this PC (one worker thread, 25 mm plate, array on a wedge, two legs):

| TFM image | Time |
|---|---|
| Page default (32 elements, one leg, 0.25 mm pixels) | 2.2 s |
| 32 elements, 256 × 256 | 5.1 s |
| 64 elements, 256 × 256 | 11.3 s |
| 128 elements, 256 × 256 | 46.7 s |
| 64 elements, 512 × 512 | 50.1 s |

It was never timed on a real phone or tablet.

## 4. What is worth keeping

| Part | Why |
|---|---|
| `refraction/` | Snell, critical angles, minimum-time ray through the wedge, interface energy (balanced to 1e-9), free-surface reflection |
| `probe/piston.ts`, `probe/rect.ts` | Exact on-axis fields, beam spread, near-field factors |
| `tofd/` timing | PCS, depth from time, dead zones, hyperbola. Not the amplitudes |
| Focal law through a wedge, grating lobes | Checked against a brute-force search |
| `fmc-tfm/` data layout | Half matrix by reciprocity, interpolation of the analytic signal |
| `ascan/gates.ts`, `ascan/dac.ts` | Gate reading and DAC/TCG |
| `geometry/profile.ts` | Outlines of lines and arcs with closure and self-crossing checks |
| 61 validation cases | Become the first golden tests of the new engine |
| Materials, blocks and library records | Each has a source and a date; unknown values are empty |
| `en.json`, `fr.json`, `ar.json` | Complete interface texts, not yet read by a native inspector |
| Test set-up and `scripts/single-file.mjs` | Work today |

Everything else is reference only. Nothing is deleted: the old app stays in the history as `legacy-v1`.

## 5. Not checked

- Firefox and Safari, a real phone, a real tablet, a screen reader.
- The French and Arabic texts by a native NDT inspector.
- Amplitudes against a real instrument or published measurements.
