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
