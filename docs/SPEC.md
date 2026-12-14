# Specification

Version for approval, 2026-12-14. Source: [REBUILD_BRIEF.md](REBUILD_BRIEF.md), section 6.1. Research: [COMPETITORS.md](research/COMPETITORS.md), [PHYSICS.md](research/PHYSICS.md), [STANDARDS.md](research/STANDARDS.md).

**MVP** = in the first public release (end of phase 9). The number is the build phase. **Later** = after the release.

## Promises that hold everywhere

- Planning and training only. The app says so on the first screen, in the footer and on every report. It never says accept or reject.
- Every picture names its model: **Ray model**, **Beam field model**, **Signal model** or **Full-wave 2D**.
- Every result has an "Explain" panel: formula, inputs, source, and the test that checks it.
- A missing library value stays empty and shows a warning. It is never filled in silently.
- Free, no login, no outside requests after loading.

## A. Projects

| Feature | When |
|---|---|
| Create, open, save and rename projects on this computer; project file (JSON with a version number) | MVP 3 |
| Templates: plate single-V, pipe girth weld, TOFD thick plate, set-on nozzle, bolt, shaft | MVP 5 |
| mm or inch at any time; SI inside | MVP 3 |
| Undo and redo for every change; one drag is one step | MVP 3 |
| Link that holds the whole project; a warning when it is too long to send | MVP 3 |
| Two set-ups (A and B) side by side on the same part | MVP 7 |

## B. Components and welds

| Feature | When |
|---|---|
| Plate; pipe with girth or long weld, scanned from outside or inside | MVP 4 |
| Nozzle set-on and set-in; T, K and Y joints; fillet weld | MVP 4, as exact 2D sections |
| Nozzle followed in 3D around the saddle | Later |
| Shaft and axle with bore, shoulders and keyway; bolt and stud with thread; flange; forging; taper; counterbore | MVP 4 |
| Bevels: square, V, double V, U, double U, J, double J, K, land, narrow gap | MVP 4 |
| Root gap, root face, cap, root bead, hi-lo, HAZ width | MVP 4 |
| DXF profile import (lines, arcs, polylines); clear message for anything else | MVP 4 |
| STEP and STL | Later |

## C. Materials

| Feature | When |
|---|---|
| Both speeds, density, attenuation against frequency, source and date | MVP 4 |
| Wedge materials, water, couplants; speed change with temperature where a source exists | MVP 4 |
| Own materials | MVP 4 |
| Coarse-grain flag with a warning: "straight rays are not reliable here" | MVP 4 |
| Bent rays in anisotropic welds | Later |

## D. Probes and wedges

| Feature | When |
|---|---|
| Straight, angle, dual and TOFD probes; linear array | MVP 4, full modelling |
| Dual linear, matrix, dual matrix | MVP 4 in the library and drawing; MVP 6 in the beam field |
| Curved and annular arrays | MVP 4 in the library; modelling Later |
| All parameters of the brief, including roof angle and wedge curvature | MVP 4 |
| Library from public datasheets, with link and date per record | MVP 4 to start, grows with every release |
| Editor, CSV and JSON import and export, search and filters | MVP 4 |

**"All probes on the market" is not possible at the first release.** Makers publish probe data but mostly not wedge speed, first-element height or offsets. Only one complete array and wedge pair was found in public data ([LIBRARY_SOURCES.md](research/LIBRARY_SOURCES.md)). So: many probes, wedges marked complete or incomplete, and an editor where an inspector types the values from the wedge's own sheet and can share them.

## E. Scan plan

| Feature | When |
|---|---|
| Sector, linear, compound, single angle, conventional | MVP 5 |
| Pitch-catch and tandem | MVP 5 |
| TOFD pair, several zones, PCS from crossover depth (two thirds of the wall at first), dead zones | MVP 5 |
| Focus: true depth, half path, projection, focal plane | MVP 5 |
| Aperture, first element, angles and step, index offset, skew | MVP 5; skew as a 3D ray |
| Up to 8 groups | MVP 5 |
| Many skips with reflection at back wall, bevel and curved walls | MVP 5 |
| Coverage of weld and HAZ in %, gaps hatched | MVP 5 |
| Beam angle to the bevel and check for lack of fusion | MVP 5 |
| Near field, -6 dB envelope, mode-conversion warnings | MVP 5 (near field, warnings), MVP 6 (envelope) |
| FMC and TFM group | MVP 7 |
| Zones along the bevel with automatic aiming | Later |

How coverage is counted: a point counts as covered when at least one chosen beam passes it with the chosen leg, inside the chosen envelope. The app always shows which rule was used. From phase 6 the rule can be "-6 dB envelope".

## F. Inspection simulation

| Feature | When |
|---|---|
| Side-drilled and flat-bottom holes, notch, planar crack, lack of fusion, lack of penetration | MVP 6 |
| Note when a flaw is too small for the fast model, with a button to the full-wave view | MVP 8 |
| Porosity cluster and slag | MVP 6, simple model, labelled as such |
| A, S, B, C, D and E scans; TOFD image with tip phases | MVP 6 |
| TFM image | MVP 7 |
| Grain noise, gain, DAC and TCG, gates I, A and B | MVP 6 |
| Sizing by 6 dB drop and by tip diffraction | MVP 6 |
| Probability of detection | Later |

## G. TFM tools

| Feature | When |
|---|---|
| 21 path sets (direct, half skip, full skip), each shown with a small drawing, because makers name them differently | MVP 7 |
| Sensitivity map per path set and flaw angle, with one number to compare sets | MVP 7 |
| Point spread and focal quality map | MVP 7 |
| Grid check: amplitude loss in dB for the chosen pixel size | MVP 7 |

The check calculates the loss and compares it with a limit the user enters. The field starts at 2 dB, marked "reported by makers for ASME V 2023 and ISO 23865; check your own copy". No fixed pixel rule is built in, because public sources disagree.

## H. Code helpers

| Feature | When |
|---|---|
| Checklist of set-up variables per technique, filled from the project, with a place for the user's clause number and limit | MVP 9 |
| Official essential-variable tables | Never copied. Users fill in from their own copy |

## I. Reports and exports

| Feature | When |
|---|---|
| Scan-plan report: drawings with dimensions, coverage, probe and wedge data, focal laws, variables, company logo | MVP 9 (first simple version in 5) |
| PNG of every view, focal-law CSV, project JSON | MVP 5 |
| Instrument set-up files | Not planned: formats under licence |

## J. Training

| Feature | When |
|---|---|
| "Explain" panel for every number | MVP 5, then in every phase |
| Full-wave 2D animation | MVP 8 |
| Guided lessons: Snell, near field, TOFD, skips, TFM path sets | MVP 9 |

## K. Reach

| Feature | When |
|---|---|
| Installs and works without internet | MVP 3, tested again in 9 |
| English, French and Arabic, right-to-left | Ready from 3. Arabic and French texts go live in 9, after an inspector reads them |
| Chrome, Edge, Firefox, Safari; tablets usable; phones view only | MVP 9 |

## Limits we state openly

- Rays and beams assume one even material. Coarse-grain welds are marked, not modelled.
- Echo heights compare set-ups with each other. They are not a promise of what an instrument will show.
- Attenuation differs more than ten times between steels. The app asks for it and never hides a guess.
- The full-wave model is 2D. In 2D a wave fades more slowly with distance than in a real part.
