# Changelog

## 0.1.0 (unreleased): Phase 0 foundations

- Physics from the v0 prototype ported to `packages/core` in TypeScript, SI units, no DOM:
  materials, probe formulas, flaw geometry, focal laws, pulse-echo A-scan, TOFD, FMC, beam synthesis, TFM.
- Changes from v0 (see AUDIT.md):
  - Carbon steel defaults now 5900 / 3230 m/s (roadmap seed) instead of 5920 / 3240.
  - TOFD: wedge delay t0 supported; PCS no longer rounded to whole millimetres.
  - FMC beam synthesis and TFM use linear interpolation of the analytic signal by default
    (phase error about ±1° instead of ±30°); nearest-sample kept as an option.
  - One focal-law implementation instead of two.
  - Materials carry source, check date and a list of values still needing a primary source.
- Validation cases shared between Vitest and the in-app Validation page (runs in a Web Worker).
- Web app shell: four workspaces, planning-aid notice on the first screen, English / French / Arabic (RTL),
  mm / inch, dark default, offline (service worker), no web fonts or third-party requests.
- v0 prototype served at `/legacy/` until parity.
