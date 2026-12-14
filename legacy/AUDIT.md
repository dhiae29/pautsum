# AUDIT.md: Phase 0 audit of the existing prototype

Date: 2026-12-10. Status: **refactor approved by the user on 2026-12-10 and carried out in Phase 0** (see DECISIONS.md and CHANGELOG.md). `index.html` is unchanged and remains the reference. Fixed in the port: P1 partly (sources and `unverified` flags; steel now 5900/3230), P9 (linear interpolation), P13 (PCS unrounded), TOFD t0 support, duplicate focal-law code. Phase 1a fixed P2 (wedge and Snell), P3 (spreading now from piston theory), P4 for single-element probes (2J1(x)/x directivity) and P7 for straight beams (back-wall law). Phase 2 fixed P6 for TOFD (back-wall shadowing; the UT corner-trap angle stays open), P8 (piston directivity, t0 everywhere, amplitudes stated as illustrative), P12 (dead zones from the pulse model, back-wall dead zone added) and item 5 (phase rule cited). Still open: P5, P6 for UT corners, P10, P11, P14, planned for Phases 3–4. Current results: docs/validation-report.md.

## 1. Summary

- The existing code is one file, `index.html` (518 lines: CSS, markup and one inline script). It runs UT, PAUT, TOFD and TFM, and every screen is computed from a model rather than drawn by hand.
- The timing and geometry physics is right where it exists. 16 characterization tests pass, among them back-wall time of flight, near field, beam spread, TOFD arrival times and depth inversion, focal-law symmetry and brute-force agreement, FMC reciprocity, and TFM point location within one pixel.
- Amplitudes are not physical. Spreading loss, reflector strength, diffraction strength and directivity are tuned shapes, not cited models. There are no reflection coefficients, no density, no wedge and no Snell's law, so Snell's law, the critical angles and wedge refraction are missing.
- The architecture cannot be kept. Physics, drawing and DOM share one block scope, all compute runs on the main thread, and nothing can be imported by a test, a worker or a CLI.
- **Verdict:** keep the physics as the reference implementation and port it function by function into `packages/core` under tests. Rewrite the UI. The base is not thrown away: the tests below pin its behaviour so the port can prove it matches.

## 2. What exists

| Area | Functions (index.html) | What it does |
|---|---|---|
| Materials | `MAT` (line 122) | 6 metals: L and S velocity, attenuation (dB/mm at 5 MHz), grain-noise level. No density, no source. |
| Flaws | `flawPts`, `scat` (141–149) | Side-drilled hole and pore as one point each. Vertical crack as 2 tips plus 3 weak face points, or a corner point if it reaches the back wall. 600 seeded grain scatterers. |
| UT | `utScan`, `utCompute` (152–166) | Analytic pulse-echo A-scan for a contact probe at 0° (L wave) or 45/60/70° (S wave, angle given directly, no wedge). Second-leg echoes via mirror image. B-scan from 201 probe positions. |
| Array engine | `elemX`, `genFMC`, `beam`, `delays` (169–190) | Synthetic FMC with element directivity, 1/√r spreading per leg, attenuation, image-source back wall, reciprocity used to halve the work. Beams synthesized from FMC by delay-and-sum. |
| PAUT | `paCompute` (191–212) | Sectorial scan (1° steps) and linear scan, optional focusing, S-scan and E-scan images. |
| TFM | `tfmCompute` (213–223) | Delay-and-sum over all pairs with complex (analytic) samples, magnitude at the end. Matches Holmes et al. (2005) in structure. |
| TOFD | `tofdGeo`, `tofdScan`, `tofdCompute` (226–243) | Lateral wave, back wall, mode-converted back wall (Fermat search), tip diffraction with phase, 3D tip distance for D-scan end tails, grain noise. |
| Drawing | `drawImg`, `drawTrace`, `drawStage`, `st*` (245–397) | Canvas A-scans, images, and an animated cross-section with wavefronts. |
| UI | `renderCtl`, `apply`, pointer handlers (399–496) | Sliders, presets, drag on canvas, theory text per mode. |

Other files: none existed before this audit. Added now: `ROADMAP.md`, `CLAUDE.md`, `AUDIT.md`, `tests/characterize.js`, `tests/build-characterize.ps1` (generates `tests/characterize.html`).

## 3. What works: characterization results

Run on 2026-12-10 in the browser (no Node.js on this machine; see section 7). 16 pass, 4 fail, 5 not implemented. Tolerances were set before the run. Two test-setup mistakes were found and fixed during the run, with no tolerance changed: one test read the wrong element pair, and the grating-lobe case first put the hole in the array's near field.

| Group | Check | Result |
|---|---|---|
| materials | Carbon steel velocities match roadmap seed 5900 / 3230 m/s | **FAIL**: stored 5920 / 3240, uncited |
| refraction | First critical angle acrylic/steel ≈ 27.6° | MISSING |
| refraction | Second critical angle ≈ 57.7° | MISSING |
| refraction | 36° acrylic wedge → ≈ 44.1° shear | MISSING |
| probe | λ, steel L, 5 MHz = 1.184 mm | PASS |
| probe | Near field Ø10 mm, 5 MHz, 5900 m/s ≈ 21.2 mm | PASS (21.2) |
| probe | −6 dB spread asin(0.51 λ/D) = 3.45° | PASS (shown ±3.5°) |
| ascan | 100 mm back wall at 33.9 µs | PASS (100.005 mm, 33.90 µs) |
| ascan | Hole at 18 mm under 0° probe | PASS (17.957 mm, within one 0.098 mm sample) |
| ascan | 60° beam, hole at 20 mm → path 40 mm | PASS (40.014 mm) |
| tofd | PCS for 25 mm, 60°, 2T/3 ≈ 57.7 mm | **FAIL**: "Optimal PCS" button rounds to 58 mm |
| tofd | Lateral ≈ 9.8 µs, back wall ≈ 12.9 µs | PASS (9.786, 12.945) |
| tofd | Tip at 15 mm inverts to 15 mm within one sample | PASS (14.97 mm, sample 0.07 mm) |
| tofd | Upper tip opposite phase to lateral wave, lower tip same | PASS (consistent with the roadmap's stated convention, which itself still needs a primary source) |
| tofd | Wedge delay t0 in depth formula | MISSING |
| tofd | Back-wall dead zone | MISSING |
| focal laws | 0° focused law symmetric within 1 ns | PASS (0 ns) |
| focal laws | Steered law monotonic | PASS |
| focal laws | Focused 30° law vs brute-force travel time within 1 ns | PASS (contact only; no wedge refraction exists to test) |
| focal laws | Grating-lobe ghost at asin(λ/p) = 52.1° ± 0.5° (far field) | **FAIL**: ghost at 50°. See finding P9. |
| focal laws | S-scan peak for hole at (112, 18) on 33.7° ± 1° | PASS (33°) |
| fmc | Reciprocity h(i,j) = h(j,i) | PASS (bit-exact) |
| fmc | Echo envelope at d_i + d_j within one sample | PASS (31.573 vs 31.517 mm, sample 0.197 mm) |
| fmc | TFM point within one pixel | PASS ((103.25, 17.75) vs (103.2, 17.7), pixel 0.5 mm; 171 ms on the main thread) |
| fmc | Sample interpolation phase error ≤ 10° | **FAIL**: nearest-sample lookup at λ/6 gives up to ±30° |

## 4. What is physically wrong or unsupported

Each item names the line and what a correct model needs. "Ad hoc" means a hand-tuned number with no source.

| # | Where | Problem | Needed |
|---|---|---|---|
| P1 | `MAT` 122 | Velocities and attenuation have no source; no density, so no impedance or reflection coefficient. Attenuation is scaled linearly with frequency and grain noise with f^1.5, both ad hoc. | Cited material records (roadmap 3.1), Z = ρc, R and T. |
| P2 | `utScan` 152–162 | Angle beams have no wedge: the refracted angle is typed in, there is no Snell's law, no wedge delay, no index-point offset, and no check against the critical angles. | `refraction/` and wedge model (roadmap 3.2). |
| P3 | `utScan` 159 | Spreading loss `35/(d+15)` is a fitted curve, not 1/r (3D point), 1/√r (2D line) or a near-field model. Amplitudes inside the near field are therefore meaningless. | Piston field model, or at least far-field 1/r with the near field marked as not modelled. |
| P4 | `utScan` 159, `genFMC` 175 | Directivity: UT uses a Gaussian fitted to the −6 dB angle (no side lobes, no nulls); arrays use cos θ · sinc, a fluid-style approximation. Neither is the contact-on-solid directivity (Miller-Pursey) for L or S waves. | Cited directivity per wave mode; state the limit in the UI. |
| P5 | `flawPts` 141–147 | Reflector strengths (hole 1, pore 0.45, tip 0.35, face 0.12, corner 1.1) are ad hoc. Crack faces scatter equally in all directions instead of reflecting specularly. Cracks are vertical only, no tilt. | Planar flaw with specular face and two diffracting tips, tilt control (roadmap 3.7). |
| P6 | `flawPts` 145, `tofdScan` 238 | Corner trap amplitude does not depend on angle. In TOFD, a crack reaching the back wall does not interrupt the back-wall signal and still gets a scaled "bottom tip". | Angle-dependent corner response; back-wall shadowing in TOFD. |
| P7 | `utScan` 161 | Back-wall amplitude and the 0.6 ratio between repeat echoes are ad hoc. Main bang is ad hoc. | Plane-reflector model with R from impedances; dead zone from pulse length and probe damping. |
| P8 | `tofdScan` 232–239 | Probe directivity is a Gaussian 26° wide around the nominal angle; lateral-wave amplitude is a constant; tip diffraction has no angle dependence; out-of-plane beam width uses a fixed 9 mm. No wedge delay t0. | Cited diffraction coefficients (or state "timing only, amplitudes illustrative"), t0 in all time and depth formulas. |
| P9 | `beam` 187, `tfmCompute` 219 | Delay-and-sum looks up the nearest sample at λ/6 spacing, so phase errors reach ±30°. This blurs focusing and is the likely cause of the grating-lobe ghost landing at 50° instead of 52.1°. Finite range (80 mm at 2.7 × near field) may add to it; the port will separate the two. | Linear interpolation of the analytic signal (as arim does), or finer sampling. Re-run the grating-lobe test. |
| P10 | `paCompute` 191 | PAUT is contact L-wave only. Real weld PAUT is mostly shear wave through a wedge; there is no Fermat refraction search. | Wedge focal laws (roadmap 3.4, Phase 3). |
| P11 | `paCompute`, `tfmCompute` | Images are normalized to their own maximum, so there is no absolute dB scale and gain means nothing across setups. | Reference-reflector calibration (for example a side-drilled hole at a stated depth). |
| P12 | `info` 399 onward | TOFD "dead zone" uses a pulse length of 2/f, ad hoc. No back-wall dead zone. | Dead zones from the actual pulse model (roadmap 3.5). |
| P13 | TOFD `optP` handler 453 | PCS is rounded to whole millimetres (58 instead of 57.7). | Keep 0.1 mm; round only in display. |
| P14 | UT B-scan | Angle-beam B-scan plots sound path, not true depth. | Depth-corrected view. |

## 5. Duplication and engineering problems

- Everything lives in one block scope: physics cannot be imported by tests, workers or a CLI. Tests had to inject an export line into a generated copy of the page.
- FMC, beams and TFM run on the main thread (171 ms for a 16-element TFM here; 32 elements freezes the UI for longer).
- `drawPanels` repaints the full images every animation frame (lines 502–512), even when nothing changed.
- `tofdGeo()` repeats its 200-step Fermat search several times per frame.
- `scat()` is rebuilt for each of 201 B-scan positions.
- Focal-law code exists twice: `delays()` for sector scans and an inline version for linear scans and `paDel()`.
- `flawPts` is called from five places with different filters (TOFD drops crack faces, the stage drops grain).
- Hard-coded English strings throughout; no i18n, no RTL.
- Loads Google Fonts (line 10), against the roadmap's "no web fonts" rule.
- No units switch (mm only), no inch.
- Follows the system theme; the roadmap wants dark by default.
- No offline support, no service worker.
- No accessibility labels on sliders beyond `<label>`, no keyboard control of canvas dragging.

## 6. Notes on this roadmap

Points where the roadmap is wrong, unclear or will block. Each has a proposed fix; none is applied until you agree.

1. **Step 2 of the kickoff asks for tests of the existing Snell and critical-angle code. There is none.** Fix: those gate numbers become Phase 1 tests, written first (test-first) when `refraction/` is built. The characterization tests above cover what does exist.
2. **The grating-lobe gate ("exactly where the formula predicts") holds only in the far field.** The first test run proved it: with the hole inside the near field, the ghost was smeared away. Fix: state the gate as "for a target beyond A²/4λ, ghost within 0.5° of asin(sin θs − λ/p)".
3. **The library plausibility rule "pitch below one wavelength in the wedge material" rejects real probes, including the roadmap's own example.** A 5 MHz probe with 0.50 mm pitch on Rexolite (2330 m/s) faces λ = 0.466 mm, so the 5L64-A32 record fails. Fix: make it a warning, and check grating lobes for the actual steering range in the part material instead of a pass/fail on the wedge wavelength. **Done (Phase 1b):** the checker warns, does not fail; the grating-lobe check over the steering range comes with PAUT in Phase 3.
4. **Carbon steel velocity differs by source** (roadmap seed 5900/3230, prototype 5920/3240). Both are common textbook values. Fix: store one cited value as the default and let gate tests set their own velocity explicitly, as the characterization tests do.
5. **TOFD phase convention is marked "verify".** The prototype follows the roadmap's convention, so the test only proves consistency. Fix: before Phase 2, cite a primary source (for example the TOFD standard's informative annex or Charlesworth and Temple's TOFD book) in the Theory panel.
6. **WASM (Rust) for FMC and TFM adds a second toolchain.** The measured cost today is 171 ms for 16 elements in plain JS. Fix: start with TypeScript in Web Workers, measure the 64-element case on a low-end phone, and add Rust/WASM only if the Phase 4 gate fails. This is a big-dependency decision, so it is yours.
7. **Standard numbers to verify before citing:** ISO 16828:2025 (edition), ISO 23865 (number and title), V1 = ISO 2400, V2 = ISO 7963. These are listed in the roadmap with "verify"; nothing will cite them until checked. **Partly done (Phase 1b):** V1 = ISO 2400 (current edition 2025) and V2 = ISO 7963 (2022) confirmed from iso.org and ANSI preview pages; their drawings were not read, so the block dimensions cite supplier pages only.
8. **Environment:** this machine has no Node.js and no git, so Vite, Vitest, Playwright and CI cannot run yet, and the work sits in a folder the app made for this session, not in a repository.

## 7. How to run the characterization tests now

```powershell
powershell -NoProfile -File tests/build-characterize.ps1
```

Then open `tests/characterize.html` in a browser. The table at the top lists each check; `window.__results` holds the same data. When Node is available these checks move to Vitest against `packages/core`, with the same numbers and tolerances.

## 8. Proposed refactor (waiting for approval)

**Approach:** strangler port. The prototype stays runnable as `legacy/prototype.html` until the new app reaches parity, then is deleted only with your approval.

| Prototype | Target module | Change on the way |
|---|---|---|
| `MAT` | `core/materials/` (JSON + source per record) | Add density, cited values, user override |
| (none) | `core/refraction/` | New: Snell, both critical angles, wedge geometry, Fermat search; Phase 1 gate tests written first |
| `lamOf`, near field and spread in `info` | `core/probe/` | Pure functions, SI units |
| `delays`, `paDel`, linear-scan inline law | `core/focal-laws/` | One implementation; wedge refraction later |
| `utScan` | `core/ascan/` | Pulse with bandwidth, cited spreading, gates, DAC/TCG |
| `tofdGeo`, `tofdScan` | `core/tofd/` | Add t0, dead zones, keep 0.1 mm PCS |
| `genFMC`, `beam`, `tfmCompute` | `core/fmc-tfm/` | Interpolated lookup, run in a Web Worker, transferable Float32Array buffers |
| `flawPts`, `scat` | `core/geometry/` | Specular planar flaw, tilt, seeded grain with visible seed |
| `tests/characterize.js` | `core/validation/` + Vitest | Same cases, same tolerances |
| drawing and UI | `apps/web/` | Rewrite in the chosen framework; i18n and RTL from the start; no web fonts; dark default |

**Order once approved:** install Node LTS and git, initialise the repository, scaffold the workspace (strict TypeScript, Vite, Vitest, Playwright, lint, CI, licence, PWA shell, i18n skeleton), port the materials, probe and focal-law functions with the characterization tests running against them, then close Phase 0.

## 9. Decisions needed from you

1. Approve the refactor plan in section 8 (port the physics, rewrite the UI, keep the prototype until parity).
2. Allow installing Node.js LTS and git on this machine, and say where the repository should live.
3. UI framework: I recommend Preact (about 4 KB, plain JSX, easy for contributors who know React). Svelte is the alternative.
4. Licence: confirm Apache-2.0 for code and CC BY 4.0 for data, as the roadmap states.
5. WASM: start with TypeScript in Web Workers and add Rust only if the Phase 4 timing gate fails (roadmap note 6).
