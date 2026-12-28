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
| Curved calibration block: angle of an arc `s / R` | Plane geometry | Radius 100 mm, wall 20 mm, 60°: corners at 50 and 40 mm, area 1884.955592 mm² by hand. `packages/core/test/blocks.test.ts` | within 0.00001 mm, 0.00001 mm² |
| Hole to the end face of a curved block: `(R - depth) sin a` | Plane geometry | Radius 100 mm, 10 mm deep, 5° from the end: 7.8440 mm, same file | radius 7.843 mm fits, 7.845 mm is refused |
| Notch `depth / sin a` long, so it reaches `depth / tan a` along the surface | Plane geometry | 5 mm deep at 45° reaches 5 mm, same file | fits 5.01 mm from the end, refused at 4.99 mm |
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

## Beam and signals (phase 6, model levels 2 and 3)

| Formula | Source | Test | Result |
|---|---|---|---|
| Field of a round probe on its axis | Rayleigh integral, PHYSICS.md 3.1 | B03: 20.8, 40 and 100 mm. `field.test.ts` | within 0.1 dB |
| Half angle at -6 dB and first zero | PHYSICS.md 3.1 | B04: 4.789° and 8.303° | within 0.06 dB |
| Sound of a small source on free steel against direction, L and T | Miller and Pursey 1954, PHYSICS.md 5.3 | B07, B08 | within 0.01 dB |
| Spreading and time through a wedge | Ray tube at one flat interface, PHYSICS.md 5.2 | Closed formula, several angles | within 0.2 %, 0.02 ns |
| A skip is the mirror image of the direct way | Mirror | `field.test.ts` | within 0.01 ns |
| Fresnel integrals | Abramowitz and Stegun, table 7.7 | `field.test.ts` | as printed |
| Hole: exact series for L and T | Brind, Achenbach and Gubernatis 1984, PHYSICS.md 6.1 | S01 to S03. `scatter.test.ts` | within 0.00001 |
| Hole far wider than the wave, 50 mm at 50 MHz | Mirror rule: S = √(radius / 2 wavelengths) | `scatter.test.ts`. Also: a number at every size and frequency that can be typed | within 1 % |
| Flat face (Kirchhoff) | PHYSICS.md 6.2 | S09: factor 2 cos(angle), 0 to 60° | within 0.2 % |
| Crack tip | Ogilvy and Temple 1983; Achenbach and Gautesen 1977, PHYSICS.md 6.3 | S10, S12, S13, S25; S11 also with its phase | S12 and S25 as printed in PHYSICS.md |
| Crack tip against our full-wave solver | - | W07 | within 0.6 dB |
| Surface wave of the full-wave solver | Rayleigh equation | W02 | within 0.5 % |
| Lateral wave: integral round the branch point of Lamb's problem | Lamb 1904; Miller and Pursey 1954 | W11: against our full-wave solver | height within 0.5 dB, phase within 12° (one cell of the grid) |
| 3 mm hole and 3 mm flat-bottom hole against the back wall, whole chain | Hand formulas, PHYSICS.md 6 | S05: -15.36 dB, S06: -18.46 dB. `echo.test.ts` | within 0.5 dB |
| TOFD tips against the back wall, 25 mm plate, whole chain | PHYSICS.md 8 | S15: -22.1 and -19.9 dB, opposite phase | within 0.2 dB |
| Back wall echo of a round probe, near field to far away, whole chain | Rogers and Van Buren 1974 | 8 to 80 mm | within 0.5 dB (worst found: 0.26 dB) |
| Reference hole at 80 %; TCG; gain | Definition | `signals.test.ts` | within 0.5 dB |
| Length by 6 dB drop | Definition | Lack of fusion 40 mm long. Two flaws in one scan are measured apart | within 1 mm |
| Depth of two TOFD tips | PHYSICS.md 8 | 15 and 25 mm deep, from the signal | within 0.3 mm |
| Near field and beam edges of the drawn field | PHYSICS.md 3.1 | `signals.test.ts` | within 10 % |

## FMC and TFM (phase 7, model levels 2 and 3)

| Formula | Source | Test | Result |
|---|---|---|---|
| Place of a point in TFM | Definition of delay and sum | S20: 64 x 0.6 mm array, point at (5, 40) mm, 0.05 mm pixels. `tfm.test.ts` | within half a pixel |
| -6 dB size of a point in TFM | Published values in S21 | 32 elements at (0, 30) mm: 1.6937 x 0.8873 mm against 1.694 x 0.885. 64 at (5, 40) mm: 1.1729 x 0.9045 against 1.173 x 0.902 | within 2 % (worst 0.3 %) |
| Spot size by plane waves | Same, S21 | Both cases of S21 | within 2 % |
| Time tables painted from rays | Search over all rays (PHYSICS.md 2) | T, TT and L, elements 0 and 40, template TFM | 0 missing, worst 2e-7 |
| Element data | Same echo as phase 6 | 16 elements summed with the delays of one beam, 2 mm hole, against the A-scan of that beam | peak within 3 %, time within 1 sample |
| Element with no time at a place | Definition | 15 of 16 elements: picture has numbers everywhere, peak near (15/16)² | 0.8 to 0.95 of full |
| First echo of a band | Definition (window and divide by the pulse) | Pure delay; and a second echo 1 us later | within 1e-9; within 0.01 |
| Grid check | Moving the grid in small steps | 0.3 mm pixels: 0.9795 against 0.9812 dB. 0.6 mm: 3.9000 against 3.9011 dB | within 0.1 dB |
| Sensitivity map ranks places | TFM pictures of the hole at both places | 2 places: map 7.09 dB, pictures 7.86 dB apart | within 1.5 dB |
| GPU sum | Processor sum of the same rows | `tfm.spec.ts`, software GPU in Edge: 0.0062 % of the highest pixel | within 0.1 % |
| S23: a real recording of a 1 mm hole at 20 mm | Velichko and Croxford 2018, CC BY 4.0. Speed 6199 m/s from the paper's aluminium (E 69 GPa, Poisson 0.334, 2700 kg/m³). Thickness and time offset from the back wall over 227 pairs (49.66 mm, 0.150 us, within 15.8 ns) | `real.test.ts` | brightest pixel at (-0.02, 19.78) mm: within 0.5 mm |
| A hole in the TFM picture | Geometry | 3 mm hole at (0, 10) mm, TT-T: brightest pixel 1.5 mm from its middle | within 0.5 mm |

**Not validated**

- One comparison with published measurements on steel, with gaps in the set-up (see "Published holes" at the end). None with the owner's instrument and none with a real weld. Otherwise the signals are right against formulas and against our own full-wave solver.
- Porosity and slag are simple models: round holes of short length, and a closed body of flat faces. Their height is a guess, their place is right.
- Rules of our own: how strong the noise is at each depth, the 60 % bandwidth when the record has none, the plastic of a wedge when the record does not name it, the limits for "flaw is small for this model". See decisions 54 to 68.
- Cases B02, B06, B09 and B10 belong to other ways of working out the field. They are not used here.
- TFM: one real recording only (S23). With the speed written in that file (6400 m/s) and no time offset the hole comes out at 20.88 mm; the calibration is needed. The sensitivity map and the pictures of a 3 mm hole differ by up to 5 dB at some places (both agree within 2 dB at most). Speed on a real GPU is not measured: this computer has none.

## Full wave (phase 8, model level 4)

Solver tests in `packages/physics/test/wave.test.ts`, `waveFaces.test.ts`, `waveScene.test.ts`. Grid 30 cells per shear wavelength for the face tests; `WAVE_DT` 0.5.

| Check | Exact | Our result | Tolerance | Source | Status |
|---|---|---|---|---|---|
| W02 surface wave speed, 20 points per Rayleigh wavelength | 2997.78 m/s | 0.12 % in the first run (test passes) | 0.5 % | PHYSICS.md 12.5 | pass |
| W05 L 30 deg, free surface: R_LL and R_LS | 0.68223, 0.93778 | within 0.01 (last measured 0.0004 and 0.0023) | 0.01 | R09 | pass |
| W05 L 60 deg: R_LL and R_LS | 0.16688, 1.00431 | within 0.01 (last measured 0.003 and 0.006) | 0.01 | R10 | pass |
| W05 SV 25 deg: R_SS and R_SL | 0.29454, 0.84435 | within 0.01 (last measured 0.0013 and 0.0024) | 0.01 | R11 | pass |
| W06 water to steel, 10 deg: R, T_L, T_S | 0.93706, 0.06126, 0.04713 | within 0.01 (about 0.0005 each) | 0.01 | R07 | pass |
| W09 absorbing edges, L and T, 10 cells per shear wavelength | below 1 % | 0.017 % of the peak at 3 receivers | 1 % | Collino and Tsogka 2001 | pass |
| Beam angle in the metal, 58 deg planned | 58 deg | 57.7 deg | 3 deg | Snell | pass |
| Fraction of L wave under a T beam, scaled | small | 0.005 % | 1 % | Snell | pass |

Not checked: W10 (energy in a closed box), W03 (stability limit) and W04 (dispersion table) have no test yet.

Speed (this computer, i5-4200M, no GPU), measured 2026-12-25 on the preview of the processor: 30 mm x 25 mm, 178 718 cells, 3 304 steps, 11 steps for each picture. The loops now run as WebAssembly SIMD (`waveFast.ts`). The calculation and its 301 pictures take 7 s, not 77 s. On the screen: Edge 29 pictures per second, Firefox 18 to 29, depending on what else the computer does. The program never shows more than 30. The larger preview for a GPU (60 mm x 40 mm) is not measured: no GPU here. The software GPU in the browser is slower and is only used for the check.

The fast loops against the old ones: `waveFast.test.ts`, within 3e-6 of the highest value of the run (weld with a hole and a crack; water on steel). Against the same solver with 64-bit numbers, 1 650 steps: the fast loops 5.7e-7, the old ones 6.0e-7 at most. W02, W05, W06 and W09 pass with their old limits. Grids that repeat from left to right, used by tests of plane waves only, still take the plain loops; so do browsers without WebAssembly SIMD.

GPU and processor agree: the check runs a 160-cell piece on both. The e2e test prints the difference.

Not validated: the probe is a push, not a wedge (decision 84); the 2D model fades more slowly with distance than a real part (decision in PHYSICS.md 10).


## Release checks (phase 9)

Measured on this computer with Edge, production build served on port 4173. Command: `npx lighthouse@13.9.0 http://localhost:4173/ --form-factor=mobile --screenEmulation.mobile=true --chrome-flags="--headless=new --no-sandbox"`.

| Check | Desktop | Mobile | Target |
|---|---|---|---|
| Performance | 100 | 90, 93, 93 (three runs, final code) | 90 or more |
| Accessibility | 100 | 100 | 90 or more |
| Best practices | 100 | 100 | 90 or more |
| SEO | 100 | 100 | 90 or more |
| Console errors | none | none | none |

Mobile performance moves by a few points from run to run; one run before the last change gave 88. It is at the target, not well above it.

Print: `apps/web/e2e/print.spec.ts` prints the report with Chromium to A4 and to Letter (size within 1.5 points, because Chromium rounds), and in Arabic layout (right to left). The PDF is not looked at by eye here: no PDF renderer is installed.

Offline: `apps/web/e2e/app.spec.ts` ("opens without internet after the first visit") passes in Edge. Also passes in Firefox 162 (2026-12-25) and in WebKit, the engine of Safari, on a Mac (2026-12-26).

Languages: English only. French and Arabic texts are not in the release (decision 88).

Checklists, guided lessons, help and the landing page were added later the same day: see the section below (decisions 91 to 93).

## Checklist, lessons, help, landing (phase 9, added)

| Formula or rule | Source | Test | Result |
|---|---|---|---|
| Leg length in the part `T / cos(angle)` | Law of reflection; Krautkramer 1990 ch. 2 | `packages/physics/test/lessons.test.ts`: 20 mm at 60 deg gives 40 mm | exact |
| Skip spacing `2 T tan(angle)` | Same geometry | 20 mm at 60 deg gives 69.2820 mm (40 sqrt 3); at 45 deg 40 mm | within 1e-9 m |
| Checklist values come from the project; not set stays null | Our own list (SPEC H) | `packages/core/test/checklist.test.ts` | 4 tests pass |
| Lesson results (Snell, near field, TOFD, skips, TFM pairs) use the tested functions above and the existing physics | Same as the functions | `apps/web/e2e/learn.spec.ts`: 60 deg, 20.89 mm, 34.64 mm, 5.87 us, 69.28 mm, 136 pairs | by hand, same values |
| Help and landing page: no "accept" or "reject"; no outside links | SPEC, CLAUDE.md | `learn.spec.ts` (help text; landing page with axe) | pass |

## Hosting on GitHub Pages (decision 94)

| Check | Source | Test | Result |
|---|---|---|---|
| Live home page returns 200 and title "UltraSim NDT" (site offline since 2026-12-27) | Decision 94 | `curl` on https://dhiae29.github.io/pautsum/ (2026-12-19) | pass |
| Live `?about` returns 200 | Decision 93 | `curl` and built-in browser text read | pass |
| Unknown address opens the app (404 status, `404.html` fallback) | Decision 94 | `curl` on `/pautsum/nope` | status 404, app title shown |
| App files load from the site itself | CLAUDE.md (no outside requests) | Built-in browser network list: index, JS, CSS, fonts all 200 from dhiae29.github.io | pass (list was partly dropped by the tab buffer) |
| Service worker registers on the live site | Decision 94; offline promise on `?about` | Registration on https://dhiae29.github.io/pautsum/ in Chrome (claude-in-chrome): ok, scope `/pautsum/`. Same page in the built-in browser pane: "An unknown error occurred when fetching the script" (pane only; the same file loads with 200) | pass in Chrome; pane-only error, not a site fault |

## Landing page Lighthouse (phase 9 check)

| Page | Preset | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| `?about` (local build, same code as the live site) | desktop | 100 | 100 | 100 | 100 |
| `?about` (local build) | mobile (default) | 100 | 100 | 100 | 100 |

Run with `npx lighthouse@13.9.0` and Edge (`CHROME_PATH`). Not run on the live site. Firefox and PDF checks: see below.

## Pages deploy rule (decision 94)

The `github-pages` environment only allowed `phase-0-foundations` by default, so the deploy from `main` failed (runs 6 and 7: "Branch main is not allowed to deploy"). Rule for `main` added in Settings > Environments > github-pages. Run 8 (main) succeeded and the live site shows the new `?about` wording.

## Firefox and PDF checks (phase 9, done 2026-12-19)

| Check | Result |
|---|---|
| Firefox 162.0.1, headless screenshot of the live home page | renders the planner; no layout fault seen |
| Firefox 162.0.1, headless screenshot of the live `?about` | renders; wording as decision 95 |
| Report PDF, A4, page 1, rendered with poppler 26.09.0 | First run: dark page and dark text, unreadable. Fixed in `styles.css` print block (white paper, black ink, `color-scheme: light`). Second run: readable. |
| Regression test `the report prints on white paper, even in the dark theme` (`print.spec.ts`) | pass |

Safari's engine and Firefox are covered below, the PDF page 2 and the Arabic print in the next section.

## Browser tests in WebKit, the engine of Safari (2026-12-26)

Playwright's WebKit on an arm64 Mac at GitHub (`.github/workflows/safari.yml`). This is the engine of Safari, not Safari itself. Tablet and phone tests imitate an iPad and an iPhone.

First run: 99 of 107 pass. After the fixes: 105 pass and 3 are skipped (one of the 108 only measures speed).

| Test that did not pass at first | Cause | Now |
|---|---|---|
| Move a panel | The browser's own drag and drop moved nothing | Panels use pointer events (decision 206). Passes |
| Copy a link | The driver knows no permission to write to the clipboard | The test asks only for reading there, and the app hands over the link in the moment of the click. Passes |
| Print, 3 tests | The driver writes no PDF in WebKit | Skipped. The print from Safari is not checked |
| Full wave and TFM, 2 tests | They expected a computer without a GPU, or one in software | They allow for the GPU of the Mac. Pass |
| Panel command before the panels are there | The test holds a file back, and WebKit counts the page as loaded only after that file | Test changed. Passes |

With the clad (2026-12-27, `dfab50c`): 105 pass and 2 fail at the first try, all 107 pass at the second with the same code. The two were the offline test (WebKit "encountered an internal error") and dragging a probe (the Mac lost its WebGL context). On GitHub's older Intel Mac 64 tests fail; the errors looked at were a lost WebGL context, as in earlier runs.

Full wave on the GPU of that Mac: 305 pictures in 10.7 s, 28.4 per second. A piece round the probe differs from the processor by 0.0000 % of the highest speed.

## Browser tests in Firefox (2026-12-25)

Installed Firefox 162.0.1, driven by Playwright 1.66.1 over WebDriver BiDi (channel `moz-firefox`), with a copy of the tests changed only where the driver needs it. The copy is not kept in the repository.

100 desktop tests: 91 pass (one only at the second try: the page load was refused once), 9 do not. The offline test passes too.

| Test that does not pass | Cause | Checked in another way |
|---|---|---|
| Print, 5 tests (`print.spec.ts` 3, `plan.spec.ts`, `blocks.spec.ts`) | The driver ignores the print view and sends the paper size in the wrong unit | Real A4 PDF from Firefox, read by eye: white paper, black text, notice present. One fault of the app found and fixed: headings of groups apart from their tables |
| Move a panel | The driver loses the release of the mouse, so no drop arrives | Since panels use pointer events (decision 206) the drag with the mouse works, and the panel keeps its place after a reload (2026-12-26, live site). Moving a border works too |
| Calibration on a block | The tab crashed under the driver | Passes when the table is read cell by cell |
| TFM, GPU against processor | Firefox gives no GPU adapter on this computer | Not checked. The TFM tests on the processor pass |
| Drag with eight groups, 16.7 ms wanted | Was slower: median 18 to 21 ms. Now 14 to 16 ms in most runs, 19 ms when the computer is busy (measured without the test, with the same steps) | Better, close to the limit. Edge: 9 ms. The limit is not loosened |

Accessibility: 27 axe scans in Firefox without the driver, no violation and no page error.

Not run in Firefox: the tablet and phone tests, which imitate Chrome devices.

## Print: page 2 and Arabic (2026-12-19)

| Check | Result |
|---|---|
| English report, A4, page 2 (poppler render) | readable, black on white; warning and coverage text shown |
| Arabic layout (`?lng=ar`), A4, page 1 | right-to-left layout correct; texts are English (no Arabic texts yet, decision 88). The notice line shows its full stop at the start (bidi display of English in RTL). Not fixed |

Page count: 2 in both.

## Windows installer (decision 96)

| Check | Result |
|---|---|
| Build: `desktop/` `npm run dist` makes `release/UltraSim NDT Setup 0.1.0.exe` (124.6 MB) | pass. Built from a mapped drive: the repo path is over the 260-character limit that NSIS needs |
| Silent install to a test folder, then launch the installed app (Playwright Electron) | planner loads at `app://ultrasim/`; no console errors |
| Hosts the installed app contacts (Playwright request list) | `app://ultrasim` only |
| Silent uninstall | pass; test folder removed |

Version 0.2.0 (2026-12-27), 126.3 MB, tested as the packed app in `release/win-unpacked` with its own data folder:

| Check | Result |
|---|---|
| Starts at `app://ultrasim/`, a plate with a clad is planned and its signals drawn | pass; no console errors |
| Hosts it contacts | `app://ultrasim` only |
| A broken address (`/%E0%A4%A`) and one that points out of the web folder | 404 |
| All files in the installer, checked with 7-Zip | readable; the same note about data after the archive as 0.1.0 |

Silent install over 0.1.0 on the owner's PC (2026-12-28): pass. The installed app says 0.2.0 and opens a copy of the data saved by the old version, with no console errors.

Not done: code signing (SmartScreen warns on an unsigned .exe); a clean install on another PC; Windows 10.

## Square cap (decision 97)

| Check | Result |
|---|---|
| Area of a square cap on single-V, plate 20 mm: added area = chord x height, chord = 3 + 36 tan 30 mm, height 2 mm | pass (`section.test.ts`, to 6 decimals) |
| Square cap with no height equals round cap with no height | pass |
| 25 random value sets per part and weld, now with both cap shapes: no open or crossing outline without a reason | pass |
| Project file version 5 opens and gets `capShape: round` | pass (`project.test.ts`) |

## Technique comparison (BeamTool gap 2)

Uses the coverage, beam and TFM code above; no new formula. Tests in `compare.test.ts`. The FMC size is the spot along x, the size of a beam is across the beam at its focus: two different estimates. The width of a beam is our own rule (decision 45).

| Check | Result |
|---|---|
| Beams and firings, counted by hand: 64 elements, 16 active, 45 to 70° by 0.5°: linear 49, sector and compound 51, FMC 16 firings; two groups give twice as much | pass |
| Coverage of a 2 x 20 mm weld, areas by hand: linear and compound 98.75 %, sector 62.4 % | within 1 percentage point |
| Smallest focus 10 mm deep, by hand: 0.7177 mm at 45°, 1.4353 mm at 60° | within 0.00005 mm |
| Smallest FMC spot in a 1 mm frame at the place of S21, against the published 1.694 mm | within 10 % |
| A sector group as FMC: 64 firings, a spot under two waves | pass |
| No focus or a focus under the back wall, FMC coverage and beams, no steered group, no probe, no bandwidth (FMC spot), one beam (coverage): null | pass |
| The project given in is not changed | pass |

## Lap joint

Geometry and the rays that exist already; no new formula. Tests in `section.test.ts`, `trace.test.ts` and `waveScene.test.ts`. Not compared with a real block.

| Check | Result |
|---|---|
| Areas by hand: plates 140 x 12 and 100 x 12 mm, two fillets of 8 mm: 64 mm² | pass |
| Only the legs are fused: with a 2 mm gap 8 mm on the plates and 6 mm on the edges | pass |
| Straight beam in the overlap turns back at the contact face, from both plates | pass |
| 45° beam: through the fillet into the upper plate, but turned back beside it | pass |
| Full wave grid: no way from plate to plate without a weld, one with it; T joint fillet: touching plates apart | pass |
| Legs larger than the edge or smaller than the gap, and a part too narrow, are refused | pass |

## Path and time at the pointer

Path = sum of the legs; time = sum of leg / speed of its wave (time = distance / speed). Tests in `beams.test.ts`.

| Check | Result |
|---|---|
| Two legs of 28.2843 mm, T at 3240 and L at 5920 m/s, half way up the second, by hand: 42.4264 mm, 11.1186 µs one way | within 0.0001 mm and 0.0005 µs |
| Nearest beam, chosen beam first, nothing near, a missing speed | pass |
| Skewed probe: the real length, not the drawn one | pass |

## Units (phase 10)

SI value = number x size of the unit. Inch 25.4 mm and pound 0.45359237 kg, both exact (NIST SP 811, appendix B). Tests in `units.test.ts` and `app.spec.ts`.

| Check | Result |
|---|---|
| Conversions worked out by hand: 0.2 in/µs = 5080 m/s, 0.2836 lb/in³ = 7850.02 kg/m³, 1 dB/in = 39.3701 dB/m and others | within 0.0005 % |
| Every unit there and back, typed on metric, US and own screens | within 1e-9 |
| A length on the screen is as fine in every unit as in mm | pass |
| Fractions only where a 64th is exact | pass |
| A project saved in metric opens the same with own units, a comma and fractions, also after a reload | pass |

## Calibration blocks (phase 11)

Paths by plane geometry (level 1): flat s = d / cos a; curved, by the law of cosines, s = R cos a - sqrt((R - d)^2 - (R sin a)^2); the path ends one hole radius before the centre. Heights from the beam field and the echo of a hole (level 3). Tests in `blocks.test.ts`, `calibrate.test.ts`, `signals.test.ts` and `blocks.spec.ts`.

| Check | Result |
|---|---|
| Outline, area, holes and notches of flat, curved and radius blocks, by hand | pass |
| Drawing on the screen: hole H1 at 60 of 300 mm and 10 of 50 mm | within 0.0001 % of the block |
| Speed, delay, gain and encoder set wrong on purpose: each step finds the true value | pass |
| Half the height needs 6.0206 dB | within 0.00005 dB |
| Height of a single hole against the curve of the reference hole | within 0.5 dB (the curve is a line between nine places) |

Not checked: a real block (phase 23, needs the owner), and the fit of a flat wedge on a curved block.

## Job data (phase 12)

Plane geometry only. Clock position: hours = start + 12 y / (pi x outside diameter), minus when it runs counter-clockwise. Scan time = length x scans / speed. Tests in `job.test.ts`, `access.test.ts`, `reportDocx.test.ts` and `job.spec.ts`.

| Check | Result |
|---|---|
| Clock position of a quarter turn, both ways, and back to a place, by hand | within 1e-9 |
| 6 m twice at 50 mm/s is 240 s | pass |
| No beam from a probe that overlaps an obstruction by 0.1 mm at either edge; no change when it only touches | pass |
| A probe moved over 300 mm loses its own length plus the width of the obstruction | within one step |
| Coverage is not joined across the gap | by the code (`afterGap`); not compared with a second method |
| Files of version 6 open with empty job data and free access | pass |

Not checked: access on a real part, and the list of suggested flaws by a welding engineer.

## Set-up and warnings (phase 13)

Formulas: highest PRF = 1 / (2 x way in the wedge / its speed + 2 x range / speed). Highest scan speed = PRF x scan step / (beams of all groups x averages); share without data = 1 - highest / chosen speed. Both are our own arithmetic: no public page with the speed formula was found. Sampling: cos(pi f / rate) of a peak is left in the worst case. Dead elements: 40 log10 (sum of the weights with / without). Element directivity: PHYSICS.md 4.1, twice. Square pulse: sin(pi f w) / (pi f). Butterworth: 1 / sqrt(1 + (f / fc)^4). Hann and Hamming: Harris, Proc. IEEE 66, 1978. Tests in `setup.test.ts` and `setup.spec.ts`.

| Check | Result |
|---|---|
| 26 beams, 2 averages, 1 mm, 5200 Hz: 100 mm/s; at 200 mm/s half the places have no data | within 1e-9 |
| Highest PRF for a range of 100 mm, with the wedge | within 1e-6 Hz of the sum by hand |
| Each of the 11 warnings: a case that gives it, one that does not; the plate and TOFD templates give none | pass |
| 4 samples a period lose 3.0103 dB; one dead element of 16 loses 1.1211 dB; a filter at its corner takes 3.0103 dB | within 0.001 dB |
| Hann and Hamming weights of 4 elements by hand | within 0.0001 |
| A dead element sends and hears nothing in the element data; all other pairs are equal | pass |
| ACG puts the reference hole of every beam at 80 % at the reference path | within 0.001 % |
| 6.0206 dB of surface loss halves every echo, the same correction brings it back | pass |
| The range does not change the reference | within 0.01 dB |
| Each reason for a place not reached, by a plan made for it (not the reason "one more leg") | pass |

Not checked: a real instrument. Its pulse, filters and dead time differ. The dead time of the instrument between shots is not counted, so a real highest PRF is lower.

## Library, wedges and temperature (phase 14)

| What | Result |
|---|---|
| Computed wedges for 45, 55, 60 and 70° shear, 60 and 0° longitudinal: the fastest way (Fermat) from every element to a far plane, without Snell's law | arrival times equal within 1 ns at the nominal angle, more than 20 ns apart at 2° beside it |
| The same wedge in a plan: beam at 60°, all delays | equal within 1e-12 s |
| Angle and height from two echo times worked out by hand (39°, 5 mm) | within 0.005° and 0.0001 mm |
| Steel AISI 1018 at 0 and 50 °C against the printed speeds (VNU Journal of Science) | within 4 m/s (L), 2 m/s (S); the paper gives ± 1 m/s and a straight line |
| Ultem at 150 °C against the printed speed (Evident) | within 1 m/s |
| Beam of 60° when wedge and steel are hot: Evident found 63° | Snell gives between 62.5 and 65° |
| Every new record has a link and a date | pass |

Not checked: a real wedge. The change per degree of steel holds from 0 to 50 °C; Evident prints a larger one up to 150 °C.

## Parts and flaws (phase 15)

| What | Result |
|---|---|
| Area of compound V, flare V, flare bevel, edge weld, buttering, backing strip, repair and both flanges by hand | within 1e-6 mm² (flare: 0.05 mm², because arcs are measured in steps of 5°) |
| Elbow and reducer: depth of the surface beside the weld by hand. Head: radii, and both centres and the touching point on one line | within 1e-6 mm |
| Every part with every weld: 25 sets of values, and 20 sets for each extra, closed, not crossing, no metal twice | pass |
| Every kind of flaw: 20 sets of values, all points in or on the metal | pass |
| Rough face: exp(-2 k² rms²) straight back, 5 MHz shear and 50 µm: 0.62495; at 60° 0.88912 by hand | within 0.0001 |
| A smooth and a rough crack square to a 60° beam: 16 elements summed with the delays of the beam, against the A-scan | peak within 3 %, time within 1 sample |

Source of the rough face: the coherent part of the Kirchhoff model for heights in a bell curve, exp(-2 k² h² sin²(grazing angle)), as in https://etda.libraries.psu.edu/files/final_submissions/9284 and, as the spread of the phase, https://cmst.curtin.edu.au/wp-content/uploads/sites/4/2016/05/jones_duncan_maggi_2013_an_initial_assessment.pdf (looked at on 2026-12-23, through a search summary; the papers themselves were not opened).

Known limit: when the beam reaches a crack about 30° off square, its tip echo changes very fast with the angle. Then the beam model, which uses one mean direction, and TFM, which uses one for each element, differ: 3.1 to 3.5 dB at 30°, 0.4 dB or less at 0, 20 and 45°.

Not checked: real flaws. The echoes of the simple models can be far from those of real ones.

## Views and analysis (phase 16)

| What | Result |
|---|---|
| Lack of fusion 40 mm long found in the scan: one indication, length, middle | within 1 mm, within 0.5 mm |
| Two flaws of 20 and 30 mm in one scan: two indications | each within 1 mm, middles within 0.5 mm |
| Distance to the surface against the measured depths | within 0.05 mm |
| 6 and 12 dB drop on a roof-shaped line by hand: 25 and 37.5 mm | within 1e-6 m |
| DGS: flat reflector of 3 mm, far away, at twice the distance: 12.04 dB less | within 0.5 dB |
| DGS: diameter of 2 and 4 mm reflectors against 3 mm | within 0.1 mm |
| TOFD curve of a point (3-4-12-13), distance to a line and to an arc by hand | exact |
| An echo all along the scan has no length and is called "shape" | pass |

Sources: DGS as the size of a flat-bottom hole at the same distance, and the fall with the square of the distance: https://ims.evidentscientific.com/en/learn/ndt-tutorials/flaw-detection/dgs-avg and https://attar.com.au/discontinuity-sizing-reflectivity-curves-and-distance-gain-size-dgs (looked at on 2026-12-23, through a search summary). The echo grows with the area of a small flat reflector: case S06. Colour scale "even brightness": Green 2011, Bulletin of the Astronomical Society of India 39, 289.

Known limit: the height in the wall comes from the beams that see the echo over the drop. For flaws smaller than the beam it is the size of the beam (a 3 mm lack of fusion reads 4.9 mm in the plate template). TOFD tips are better.

## Corrosion (phase 17)

| What | Result |
|---|---|
| Even wall of 10 mm, every place of the map | within 0.1 mm |
| Corroded area 1, 2, 3 and 5 mm deep in a 10 mm wall: smallest wall | within 0.1 mm |
| Lamination at 4 mm; stepwise cracks at 3.5, 4.5, 5.5 and 6.5 mm | within 0.1 mm |
| Smallest wall, share under the limit and share without an echo, by hand | exact |

Compared with the shape that was drawn, not with real steel. The corroded area is a smooth hollow: real pits are rough, and small ones give a weaker echo or none. The pipe is drawn along its axis; an array laid round the pipe is not modelled.

## More techniques (phase 18)

| What | Result |
|---|---|
| Speed of water at 20 °C: 1482.38 m/s; highest near 74 °C | within 0.01 m/s |
| Surface wave: exact roots for Poisson 0 and 1/4 | within 1e-6 m/s |
| Immersion, 20 mm of water, wall of 10 mm on the wall map | within 0.1 mm |
| Least water for a wall: wall times speed of water over speed of the part | exact |
| Through a wall of 40 mm: arrival | within 0.2 mm of the way |
| Through-transmission: flaw far wider than the beam; edge of the flaw in the middle of the beam | under 5 % left; half left, within 0.05 |
| TOFD with two arrays: both tips of a 10 mm crack against the times by hand | within 0.3 mm |
| Parallel TOFD: upper tip at five places against the curve by hand | within 0.3 mm |
| Lateral wave taken off: far from the flaw; upper tip of a short crack; back wall | under 10 % left; over 80 % left; the same |
| Along the weld: a transverse crack against the same crack upright in a plate | the same echo |
| Scan along the weld: corner echo is highest where the 60° beam meets the corner; its path | within 4 mm; within 0.5 mm |

Sources: water: Marczak 1997, coefficients as printed at https://gorbatschow.github.io/SonarDocs/sound_speed_water_marczak.en and in the R package sonar, https://rdrr.io/cran/sonar/man/SpeedOfSoundPureWaterMarczak.html (looked at on 2026-12-23). Surface wave: Rayleigh 1885, the equation in PHYSICS.md W01. Shadow of a flaw: Kirchhoff and the rule of Babinet. TOFD curves: geometry.

Not compared with real steel. Echoes that go back and forth in the water or in the delay line are not in the signals: only the warning speaks of them. The curve of a pipe is left out along the weld.

## Zonal scan (phase 19)

| What | Result |
|---|---|
| Zones on a single V of 16 mm: depths, places and direction of the face by hand | exact |
| Beam to each bevel zone: angle to the face; distance from the middle of the zone; path (2 T - z) / cos of its angle | within 0.3 degrees; within 0.05 mm; within 0.05 mm |
| Upright root face with 70 degrees as the last angle: 20 degrees from square, and a warning | pass |
| Other angles from square on five bevels: most zones that have a beam | within 0.5 degrees |
| Lack of fusion 2 mm high in one zone: highest in its own strip; place of the echo; next strips; strips further away | over 100 %; within 0.3 mm; at least 6 dB less; under the gate |
| 20 dB of lost contact: height of the echo | a tenth, within 0.005 |

Source: geometry and Snell's law. No real zonal block was compared. A beam is wider than a small zone, so the next strip hears a flaw near the border: that is shown, not hidden.

## Imaging (phase 20)

| What | Result |
|---|---|
| A point at three places, with TFM, PCI, SAFT and PWI (pixel 0.1 mm) | each within half a pixel |
| Height at the point by hand: TFM all pairs, SAFT all elements, PCI 1; PCI with a floor of twice the height: one third | within 0.005 |
| PCI of a point ten times weaker; TFM of the same | the same; a tenth |
| PWI where no wave passes | zero |
| Envelope off: 0.1 mm below the point, by hand 0.49 of the envelope; 0.3 mm below, half a wave there and back | within 0.05; over 0.95 |
| Angle and height of a probe that leans 1.5 degrees, from its surface echoes at 100 MHz | within 0.02 degrees; within 0.004 mm |
| Adaptive TFM in water: hole at the place it has with a straight probe; without adaption | within one pixel of 0.1 mm; more than 1 mm off |
| The back wall under the leaning probe, at three places | within 0.3 mm of 25 mm |
| DDF at 12, 20, 35 and 60 mm against a receiver focused at that depth | within 0.3 dB |

Sources: TFM: Holmes, Drinkwater, Wilcox 2005, NDT & E International 38, 701 to 711, doi 10.1016/j.ndteint.2005.04.002. Phase: the idea of Camacho, Parrilla, Fritsch 2009, IEEE Transactions UFFC 56, 958 to 974, doi 10.1109/TUFFC.2009.1128; the paper weighs the sum with a phase factor, our picture is the sum of the phases alone. PWI: Le Jeune, Robert, Lopez Villaverde, Prada 2016, Ultrasonics 64, 128 to 138, doi 10.1016/j.ultras.2015.08.008. SAFT, DDF and the surface: geometry.

The titles, pages and numbers of the papers were looked up on 2026-12-23. Their full texts were not read, and no picture was compared with theirs or with real steel.

## Help and training (phase 21)

| What | Result |
|---|---|
| Wizard: plates of 10, 12 (one side only), 16, 20 and 30 mm and a 12 mm girth weld, with single V, double V and single bevel | no open piece in any of the six |
| 300 hidden flaws in a weld and 300 in a pipe wall: in the metal, inside the scan, all kinds come up, share without a flaw | pass; between 10 and 25 % |
| Place of a flaw by hand: middle, upper end, height | within 1e-9 m |
| Exam in the browser: the drawing before and during it, the stored project, the browser storage | the same picture; no flaw in them |
| Eight kinds of questions, 40 of each, worked out a second time by hand formulas from the numbers on the screen | within half of the limit for an answer |
| Own readings: 40 against 80 % is -6.0206 dB; mean and largest difference | within 0.0001 dB |

Sources: greedy set cover: Chvatal 1979, Mathematics of Operations Research 4, 233 to 235. The formulas of the questions are those of the app, each with its own source above.

The wizard was not compared with plans made by an inspector. Its 16 mm single bevel plan looks from one side only, since the wedge has no room on the other side of a 200 mm wide plate, and meets one face at 66 degrees from square: the screen says so.

## Languages (phase 22)

| What | Result |
|---|---|
| Every text of the app in French and Arabic, with the same places for values and all plural forms | pass |
| Walk through the steps, 12 windows and the signals in both languages, looking for English texts and common English words | none left, but titles of standards |
| No language says accept or reject, but the one notice that the app never does | pass |

The words were chosen without a standard vocabulary at hand and were not read by an inspector. Words to look at first are in docs/LANGUAGE_REVIEW.md.

## Research tests (phase 24)

In `research.test.ts`; none of these formulas is in the app. The results and what is not proven: [PHASE24.md](research/PHASE24.md).

## Beam in space

Source: PHYSICS.md 5.2, point sources through a flat surface. Tests in `beam3d.test.ts`.

| Case | Against | Result |
|---|---|---|
| V3D1 | Round probe in one fluid, on its axis: closed form of O'Neil 1949, https://doi.org/10.1121/1.1906542 | within 0.02 of the pressure at the face |
| V3D2 | Round probe through water into steel, on its axis: the same form with the steel path times the speed ratio | within 0.05 dB |
| V3D3 | A place met after the far wall against a thick part, straight down | within 0.05 dB |
| V3D4 | 16 elements, 55° shear: 15 places beside the beam against our 2D field, there and back | within 0.3 dB, where the field is above -20 dB |
| V3D5 | Matrix probe with 16 x 4 elements, skew 10°, 0° and -10° at 150 mm depth | within 1°. At -15° the side lobe is stronger, at 9.9°; its formula says 9.7° |
| V3D6 | A focus makes the beam of a matrix probe narrower both ways | pass |
| V3D7 | Dual matrix probe: the same on both sides of the middle | pass |

Not checked: a real matrix probe, and any other program. V3D4 is one model of ours against another. Left out: the pulse (one frequency only), curved surfaces, the weld with its cap, and the curve of a pipe across the beam. The lean of the wedge and the roof angle are taken one after the other, which is right for small roof angles only.

## Echoes in space

Source: the same point sources, sent and heard, with the Kirchhoff rule of PHYSICS.md 6 written for any direction. Tests in `echo3d.test.ts`.

| Case | Against | Result |
|---|---|---|
| E3D1 | A face in space against the flat kernel, everything in one plane; a shear wave that moves along the face comes back whole: 2 cT cos(angle) | within 0.001 and 0.000001 |
| E3D2 | Matrix probe without skew against one row of the same size in the 2D model: hole, disc, crack | within 0.3, 0.3 and 1.5 dB, same time |
| E3D3 | Beam turned by 45°: a crack along the weld and one across it are mirror pictures | within 3 dB. One has the exact echo of its edges, the other the Kirchhoff one |
| E3D4 | A small pore is found where the turned beam goes: skew 10°, electronic skew 10°, and 25° with -8° | within 1.6 mm, at 1 mm steps |
| E3D5 | A disc square to the beam answers less when the beam is turned by 5° and 20° | at least 1 and 15 dB |
| E3D6 | A crack across the weld, cut finer or coarser | within 1.5 dB from one to the next |

Not checked: a real skewed or matrix probe, any other program, and a published number for a skewed beam. E3D2 is one model of ours against another. Left out: echoes that change wave, shadows of root and cap, curved surfaces and pipes that curve under the beam.

## STL, POD and the lessons on grain and plates

Tests in `stl.test.ts`, `pod.test.ts` and `plateWaves.test.ts`.

| Case | Against | Result |
|---|---|---|
| STL1 | Round bar of 64 sides, cut across: area of its polygon | within 0.005 mm² |
| POD1 | Published fit of the O-ring readings (Dalal, Fowlkes, Hoadley 1989): 15.04, -0.2322, errors 7.379 and 0.1082, deviance 20.32 | all digits given |
| POD2 | 400 made-up trials of 100 flaws from a known curve, a50 2 mm, a90 4 mm | middle of a50 within 0.05 mm, of a90 within 0.2 mm; a90/95 is at or above the true a90 in 90 to 99 % of the trials (95 % is meant) |
| GRN1 | Christoffel's equation along the grain and at 45°, type 308 steel (Connolly, thesis, table 2.3): closed forms | within 0.000001 m/s |
| GRN2 | No bending at 0, 45 and 90° | within 0.000001°; the most is 21° longitudinal and 50° shear |
| LAM1 | Rayleigh-Lamb: thin plate, bending, Lamé wave, Rayleigh wave | within 0.01, 0.5, 0.0001 and 0.05 % |
| LAM2 | Speed of a pulse in a thin plate: the same as the wave for S0, twice the wave for A0 | within 0.05 % and 0.05 |

The HTHA lesson has no model: it divides two typed speeds. The two ratios in its text are published ones (PMC9267232).

Not checked: an STL file from a CAD program, the POD numbers of another program with real trials, and published values for the most bending.

## Published holes (2026-12-26)

The first comparison of echo heights with measurements on steel. Source: [Extende](https://www.extende.com/ndt-simulation/documentation/experimental-validation-of-civa-models/experimental-validation-of-civa-ultrasonic-models/ultrasound-calibration-defects/side-drilled-holes/ut-sdh-side-drilled-holes-at-different-depths-and-phased-array-probes/), 2 mm side-drilled holes 5 to 35 mm deep at 45, 50, 55 and 60°, transverse wave, 28 elements of 48, 5 MHz, pitch 0.7 mm, wedge 21°, focus at 20 mm. The measured points were read from the pictures, to about 0.3 dB. Zero is the hole at 20 mm and 45°. Test: `readings.test.ts`.

| Set-up | Holes 5 to 15 mm | Holes 20 to 35 mm |
|---|---|---|
| As printed, focus 20 mm | within 1.6 dB | up to 4.2 dB apart, ours is too low |
| Focus 22 mm | within 1.6 dB | within 2.2 dB |

A second set on the same page: 45° only, holes 4 to 32 mm deep, focus at 4, 12, 16, 20 and 24 mm as printed (the picture for 8 mm could not be read). One zero for all 40 holes, nothing adjusted: 1.3 dB rms, 39 holes within 2.7 dB, the hole at 4 mm with the focus at 4 mm 3.9 dB too high.

What this says and does not say:

- The page does not print the element length, the bandwidth, the height of the wedge or which 28 elements were used. We took 12 mm, 60 %, 6 mm and the middle ones. Other lengths (6 to 20 mm), heights (4 and 8 mm) and first elements (1 and 21) move the largest difference between 3.9 and 5.5 dB.
- The page calls 20 mm the depth where the beam is strongest. The depth typed for the delays may be another one. The 22 mm were chosen after seeing the result, so that row is no proof. It shows that 2 mm of focus change these echoes by up to 4 dB.
- At 45° the printed focus fits, so the focus alone does not explain the 3 to 4.2 dB at 50 to 60° beyond the focus. These beams are steered away from the 30° the wedge gives by itself. The cause is open. The owner's readings, with a known set-up, must decide.
- The comparison now looks for the highest echo, as an inspector does. At the same depth, beyond the focus, that reads up to 2 dB more than a hole on the axis, mostly because the highest echo then has a shorter sound path.
- The reference hole of the app (DAC, TCG, ACG, block holes) is now moved across the beam to its highest echo as well, at the same sound path (decision 211). The place is found with the sound field at seven frequencies, the echo is worked out there. Against a plain search in steps of 0.25 mm on the plate template with a strongly focused beam (28 elements, focus 20 mm): within 0.15 dB from 8 mm path on. At 6 mm and 45° the beam has two tops and the lower one is taken: 3.2 dB too low. An immersion probe: 0.7 dB too low at worst. Tried on six templates and one focused group: up to 0.5 dB at 20 mm path, up to 0.2 dB from 30 mm on; closer to the probe a focused group changes by up to 3.4 dB.

## Clad on the inside (2026-12-27)

Tests: `packages/core/test/clad.test.ts`, `packages/physics/test/clad.test.ts`. Model: both metals even and fully bonded. The way through and back at the bond line comes from the same solver as every interface (PHYSICS.md 2.1), with both metals held together.

| What | Result |
|---|---|
| Place, length and angle of both legs by Snell's law by hand: L at 0 and 45°, T at 45, 60 and 70° | within 1e-9 m and 1e-6° |
| Pipe cut across: r sin(angle) / c stays the same on each circle | within 1e-9 |
| Bond line with nothing behind it, against the echo of a free face: L at 0, 30, 60°, T at 0, 20, 50° | the same within 1e-6 |
| Bond line struck squarely: energy ((Z1 - Z2) / (Z1 + Z2))² | within 1e-12 |
| A clad with the numbers of the base metal: walls, holes and cracks against no clad | walls within 1e-4, flaws within 1e-6 |
| Back wall and a hole in a clad with other density: 4 Z1 Z2 / (Z1 + Z2)² of those without | within 0.05 dB |
| Echo of the bond line: (Z2 - Z1) / (Z2 + Z1) of a free wall at that depth | within 0.05 dB |
| Time of the back wall: 2 (d1 / c1 + d2 / c2) by hand | within 0.05 µs |

Known limits: no grain noise and no bending of the beam by the grain, which are strong in real austenitic clad; the loss of the clad is that of the base metal; waves that change at the bond line are left out. A crack through the bond line is cut there: seen edge-on by a 0° beam its very weak echo moves by 0.8 % for that reason alone.

Not checked: a real clad block.
