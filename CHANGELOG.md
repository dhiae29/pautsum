# Changelog

## 0.2.0 (unreleased): Phase 1a, conventional UT

- Core: Snell's law, both critical angles, wedge geometry (index offset, wedge path, two-way delay),
  wedge-to-part energy transmission (L and S) and shear loss at each skip bounce.
- Core: circular-piston beam from 2J1(x)/x: −6 dB and −20 dB spread, exact on-axis field, near field
  with wedge correction.
- Core: conventional A-scan with pulse bandwidth, far-field echo laws for back wall, side-drilled and
  flat-bottom holes, skip legs, attenuation and seeded grain noise; gates (peak or first flank, depth with
  leg folding, surface distance) and DAC/TCG.
- 16 new validation cases, including all Phase 1 gate numbers. 37 pass, 0 fail, 4 planned.
- UT workspace: examples, part and velocity editing, straight and angle probes on acrylic or Rexolite,
  reflector editor, cross-section with beam edges, near field and skips, A-scan (computed in a Web Worker)
  with gain, range, RF or rectified display, gates A and B, DAC/TCG, saturation at 110 %, and a Theory panel
  with formulas and limits. English, French and Arabic.
- Test that every interface text exists in all three languages.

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
