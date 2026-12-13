# Decisions

## 2026-12-10: Characterization tests run in the browser for now

- **Decision:** test the prototype by generating a copy of `index.html` that exposes its internal functions, and running the checks inside that page.
- **Reason:** the roadmap requires tests before touching the existing physics, but this machine has no Node.js yet, and the prototype's functions are block-scoped. Generating a copy leaves `index.html` unchanged.
- **Ends when:** Node is installed and the physics is ported to `packages/core`; the same cases then move to Vitest.

## 2026-12-10: Test scenarios fixed, tolerances unchanged

- The first run had two test-setup errors: a wrong element-pair index in the FMC echo-time test, and a grating-lobe case with the target inside the array's near field. Both setups were corrected. No tolerance was changed.

## 2026-12-10: Refactor approved; prototype kept

- **Decision (user approved):** port the prototype physics into `packages/core` under tests, rewrite the UI, keep `index.html` until the new workspaces reach parity. It is served at `/legacy/` (copied at build time with the web-font links removed).

## 2026-12-10: Node.js and git installed

- **Decision (user approved):** install Node.js (v26) and git with winget. The browser-run characterization page (`tests/`) is kept as a record of the v0 results; the same cases now run in Vitest.
- Git identity is a generic project identity, not the user's personal details.

## 2026-12-10: Preact for the UI

- **Decision (user delegated):** Preact with signals.
- **Reason:** about 4 KB, React-style components that most contributors know, fast on low-end phones. Svelte was the alternative; Preact's JSX keeps the build simple with TypeScript strict.

## 2026-12-10: Licences Apache-2.0 (code) and CC BY 4.0 (data)

- **Decision (user delegated):** as proposed in ROADMAP.md 9. Apache-2.0 includes a patent grant; CC BY 4.0 lets others reuse the library data with credit.

## 2026-12-10: TypeScript in Web Workers first; Rust/WASM deferred

- **Decision (user delegated):** all physics in TypeScript, heavy work in Web Workers.
- **Reason:** one language for contributors; v0 TFM (16 elements, 0.5 mm grid) took 171 ms. Revisit only if the Phase 4 timing gate fails on the low-end phone profile.

## 2026-12-10: Material values without a primary source

- **Decision:** carbon steel, aluminium, Rexolite and water use the ROADMAP.md seed values; stainless, titanium, copper and cast iron keep the v0 values. All of them are listed in each record's `unverified` field and the UI shows a warning. Densities without a source are `null`.
- **Sourced:** acrylic longitudinal velocity and density from https://www.ndt.net/links/proper.htm (citing Selfridge, IEEE Trans. Sonics Ultrason. SU-32(3), 1985), checked 2026-12-10.
- **Tried and failed:** the Evident/Olympus velocity table (URL not reachable) and NDE-Ed (blocked). To do before Phase 1 ends: find a primary source for metals and water.

## 2026-12-10: Interpolation in beam synthesis and TFM

- **Decision:** linear interpolation of the analytic signal is the default (phase error ±1.1° at λ/6 sampling vs ±30° nearest-sample, AUDIT.md P9). Nearest-sample stays available to compare with v0.
- **Effect:** the far-field grating-lobe check now lands at 51.75° against 51.88° expected (v0: 50°).

## 2026-12-10: npm audit warnings accepted for now

- `npm audit` reports moderate issues in build-time dependencies of `@preact/preset-vite` (css-what via its prerender plugin, glob). They are not shipped to users and the prerender plugin is not used. The suggested fix downgrades the preset; recheck at each phase gate.

## 2026-12-11: Phase 1 split into 1a (physics and A-scan) and 1b (library, blocks, geometry)

- **Reason:** the gate numbers depend only on 1a. Library records, V1/V2 and geometry generators need sourced dimensions and a curved-boundary ray tracer, which is a separate piece of work. ROADMAP.md records the split. Phase 2 does not start until 1b is done.

## 2026-12-11: Gate cases use acrylic 2730 m/s; the app uses the cited 2750 m/s

- The roadmap's 27.6°, 57.7° and 44.1° follow from 2730 m/s. The only cited value found so far (ndt.net, Selfridge 1985) is 2750 m/s, giving 27.8°, 58.4° and 43.7°. Both are typical; acrylic grades differ. The validation cases state 2730 explicitly so the gate stays as written; the UI shows results for the library value, which the user can see and the wedge record cites.

## 2026-12-11: Echo amplitude model

- Far-field reflector laws derived from the on-axis piston field: back wall πD²/(8λs), flat-bottom hole π²D²d²/(16λ²s²), side-drilled hole (πD²/(4λs))·√(d/(8s)) by geometric optics. The same method reproduces the exact back-wall result, which is the check on the derivation. Distance laws (−6, −9, −12 dB per doubling) are validated.
- Inside the near field the amplitude is held at its value at N (stated as a limit in the Theory panel); no ad hoc curve.
- Wedge-to-part loss: fluid-on-solid coefficients (couplant passes no shear), two-way factor = energy transmission by reciprocity. Energy conservation is checked at every angle.
- Shear loss at each skip: free-surface SV reflection coefficient (|R| = 0.128 at 30° in steel, which is why 30° shear is avoided).

## 2026-12-11: Instrument behaviour

- Screen saturates at 110 % full screen height. Readings above show "> 110 %", and DAC recording is blocked until the gain is lowered.
- Presets set the gain so gate A reads 80 %, as an inspector would before measuring.
- DAC is drawn straight between points on a dB scale; TCG brings every DAC point to the level of the first. The app shows "level relative to DAC" in dB, never an accept/reject label.

## 2026-12-10: Locale-aware numbers

- Numbers are formatted with `Intl.NumberFormat` for the chosen language (with the `ar` locale, Chrome shows Western digits 0–9, which most NDT readers in the region use; switch to `ar-EG` if users ask for Arabic-Indic digits). Equations, measured values on the Validation page and units stay left-to-right.

## 2026-12-11: Phase 1b data and modelling choices

- **V1 block, partial.** Public supplier pages give the overall size (300 × 100 × 25 mm), the R100 radius and the 50 mm hole. None gives the arc centre, hole positions, slots or the step. The profile therefore models the outline with R100 only. It assumes the radius equals the block height, so the arc centre sits on the scanning surface at 200 mm; that is how the block is used for 100 mm range calibration. Everything else is `null` and not drawn. The UI shows a "modelled in part" warning.
- **V1 small hole: stored as null.** Sonatest lists 1.5 mm for its ISO 2400 block. Fidgeon lists 3.0 mm for its EN 12223 / ISO 2400 block and 1.5 mm for the older BS 2704 V1/5. We cannot settle this without the standard.
- **Sonatest URL swap.** On 2026-12-11 the Sonatest URL ending `v1-a2-block` served the V2/A4 page, and `v2-a4-block` served the V1/A2 page. Each source string in `library/blocks.ts` names the page title it actually showed.
- **V2 block: not modelled.** The published values are 75 × 43 mm, 12.5/20/25 mm thick, R25 and R50, and a 1.5 mm SDH. They do not fix the outline (where the radii meet the 43 mm height). The `v2-block` case stays planned.
- **Rectangular near field.** We use N = k·L²·f/(4c), with L the long side and k from the aspect-ratio table in the Evident beam-characteristics tutorial (checked 2026-12-11). The page shows the formula only as an image, so the long-side reading was confirmed independently. The exact on-axis Rayleigh integral (our derivation, in `probe/rect.ts`) gives the last axial maximum within 2.3 % of the table for 10 mm crystals (where finite-λ shifts are expected) and within 0.5 % for 20 × 6 mm.
- **Echo amplitudes for any crystal shape** use the radiating area S. The disc laws become S/(2λs) for the back wall and so on. With S = πD²/4 they reduce exactly to the Phase 1a formulas, so no existing number moved.
- **Ray-traced blocks.** For a profile, a fan of 361 rays over the −20 dB beam is traced with mirror reflections on lines and arcs. Rays that return through the probe footprint make echoes. Amplitude is the back-wall law × the best ray's two-way directivity × the shear losses at each bounce. Echo times are exact; focusing by curved surfaces is not modelled, and there is no L↔S conversion yet (stated in the Theory panel's limits).
- **Setup files** are JSON (`format: ultrasim-ut-setup`, `version: 1`, SI units) and are loaded field by field against the defaults. Unknown keys are dropped, wrong types are ignored, and foreign files are refused. URL links are moved to Phase 7 with sharing.
- **Library records keep datasheet units** (MHz, mm, degrees), so contributors can type values as printed. Conversion to SI happens where records are applied. The checker treats a pitch above the wedge wavelength as a warning only, per AUDIT.md section 6.
- **`sideEffects: false` on the core package**, so the validation cases stay out of the main bundle (main JS 117 → 100 kB).
## 2026-12-11: Block data from the user's research and a second search

- **Added, with sources:**
  - V1 slot sizes: 6.0 deep × 2.0 wide, and an R25 slot 1.5 deep × 3.0 wide.
  - V1 sections giving 85, 91 and 100 mm.
  - The V1 Ø50 insert exists; its length is unknown.
  - V2 thickness options 12.5, 20 and 25 mm, scales 35° to 75°, and the ±0.1 mm tolerance.
  - Values where suppliers disagree are stored as options for the user to pick, not as one number: V1 small hole 1.5 or 3.0 mm; V2 hole 1.5 or 5 mm.
- **Still unknown after searching:** hole, slot, step and insert positions on V1; the V2 centre position and which ends the radii form. Supplier catalogues show these only as vector drawings, which could not be read.
  - Deducing "V2 centre 25 mm from the R25 end" from 75 = 25 + 50 would assume both arcs are block ends. No source says so, so the value stays null.
  - The V1 R100 centre at 200 mm stays a stated assumption, shown in the UI.
- **Scribd uploads not used as sources.** They are third-party copies of standards and course notes, so they are neither primary nor clearly licensed. This drops the "200.0" drawing label and the 23 mm insert length from the user's notes.
- **Block-steel velocities (5920 ± 30 and 3255 ± 15 m/s, ISO 7963:2006).** These come from the user's notes. The iTeh preview file could not be read here (encrypted or damaged), so the material `block-steel-iso7963` lists both velocities as unverified. Density, attenuation and grain are null. `grain_noise` became nullable for this.

## 2026-12-11: Phase 2 (TOFD) modelling choices

- **Pulse duration** is the −20 dB full width of the Gaussian envelope already used for A-scans: σ = 2√ln2/(πBf), τ = 2σ√(2 ln 10). At 5 MHz and 60 % bandwidth, τ = 0.758 µs. The prototype used 2/f, which had no stated basis (AUDIT P12).
- **Dead zones.** A tip is resolved from the lateral wave if it arrives at least τ later: √(S² + d²) = S + cτ/2. The back-wall dead zone uses the same rule below the back wall time. Both depend on PCS, frequency and bandwidth, as in practice.
- **Phase rule only for symmetric pairs.** In a symmetric pair the upper tip is in opposite phase to the lateral wave and the lower tip in phase. Bloodworth and Debroise ("Using phase relationships in non-symmetric ToFD configurations", e-Journal of NDT, July 2023, https://www.ndt.net/?id=28269, read 2026-12-11) show that this can fail when the pair is not symmetric. The simulator models symmetric pairs only and shows the expected phase as a marker that can be switched off.
- **Amplitudes are illustrative.** Tip strength is a constant, the lateral wave is a constant 0.5, and directivity is a circular piston of the effective crystal width D·cosβ/cosα. No published diffraction coefficients are used yet, so amplitude comparisons between tips mean little. Times are exact. The Theory panel states this limit.
- **Shadowing.** The back-wall echo is averaged over 41 reflection points across the first Fresnel radius √(λL/2). A point is blocked if a crack crosses either leg, weighted by the crack's overlap with the beam along the scan. A surface-breaking crack between the probes reduces the lateral wave by (1 − z/λ). This is geometric, not a diffraction solution.
- **Cursor depth** assumes the flaw sits on the pair centre, which is the usual TOFD assumption. The flaw table shows the error for an off-centre flaw (for example 13.00 mm reads 13.69 mm at 10 mm offset), so users learn why lateral position matters.
- **Cross-section view** zooms to the probe pair (at least four wall thicknesses wide), not the whole block, so the beams and dead zones can be seen.

## 2026-12-12: Audit fixes

- **Side-drilled holes read at the near edge.** The echo path is the path to the centre minus d/2, because a cylinder reflects specularly at the point facing the probe. The amplitude law uses the same path. The `gate-reading` case now expects 29 mm for a Ø2 mm hole centred at 30 mm (hand value). No tolerance was changed.
- **Setup files are refused when any known value is unusable.** This replaces the earlier rule that wrong types fall back to the defaults (2026-12-11 Phase 1b): a silent default gives a set-up that differs from the file. Unknown keys are still dropped and missing ones still take the defaults. The limits allow 0.2 % slack, because fields typed in inches are rounded to 0.001 in.
- **TOFD positions are measured from the pair centre** and the plate has no ends. The block length did nothing except place the grain and trigger a warning the user could not act on.
- **Flaw depths are limited when they are used, not when they are stored.** Typing 150 passes through 15, and limiting the stored depths there would lose them.

## 2026-12-12: PAUT and TFM pages (first delivery of Phases 3 and 4)

- **One array set-up for both pages**, so the same probe and flaws can be compared as a scan and as a TFM image. x = 0 is the middle of the array.
- **Scan images use one hue from the background colour outwards**, not the prototype's rainbow: equal steps look equal, and it works for colour-blind users.
- **Work limits:** 200 MB of signals and 1.5 billion additions. Above that the page warns and does not compute.
- **Two old cases now use a true point scatterer** instead of a hole, because holes now reflect at their near edge. Tolerances are unchanged.
- **The FMC reciprocity case compares two separate computations** (the array numbered from each end), because each pair is now stored once.

## 2026-12-13: One-file version and first online copy

- **`scripts/single-file.mjs` packs the normal build**, without a new dependency. It stops with an error if the bundler output no longer has the expected shape.
- **Workers run as classic workers in the one-file version.** Chromium browsers refuse module workers on `file://`.
- **First online copy: a claude.ai page, private to the owner.** It needs no new account and the owner decides who sees it. A permanent public address (GitHub Pages or Cloudflare Pages, ROADMAP.md 2) is still open: it needs the owner's account and the final product name.
