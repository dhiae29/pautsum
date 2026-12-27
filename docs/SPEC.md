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
| STL, cut by a plane into a section | Built (2026-12-25) |
| STEP | No, see research/PHASE24.md. Save as STL or DXF |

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

## L. Full product specification of the owner (2026-12-22)

The owner's document "UltraSim NDT: Full Product Specification" was compared with the code on 2026-12-22. Its status marks came from our documents; the marks here come from the code. Everything in it that we lack is listed with the phase that builds it ([PLAN.md](PLAN.md), part 2). What is not listed is there already.

**Built since, or marked wrong in that document:** lap joint with the air gap, technique comparison, Word report, report templates, path and time at the pointer.

| Area | We lack | Phase |
|---|---|---|
| Units | Metric, US and own profile; speed, time, frequency, density and loss in other units; cm, m, ft; decimal comma; fractions of an inch | 10, built |
| Units | Pipe size as NPS, DN and schedule; clock position | 12, built; pipe sizes as an own list (decision 118) |
| Calibration | Screen and workshop drawing for the block designer; V1, V2, phased array, hole, notch and TOFD blocks; steps for speed, wedge delay, sensitivity, TCG, encoder; calibration report | 11, built; V2 and phased array block wait for sizes (decision 112) |
| Job data | List of codes and standards (number, title, edition, date checked, link; no text or tables); welding process; welding position with flaws to suggest; clock position of a flaw | 12, built |
| Access | One or two sides, inside or outside, obstructions that limit the probe | 12, built |
| Reports | Logo, revision, client and job number, reviewed by, checklist and focal laws in the report, inspection time | 12, built |
| Set-up | Pulse width, filters, PRF, averaging, rectification, range, sampling; dead elements; apodisation; transfer correction; ACG | 13, built |
| Warnings | Scan speed against PRF, aperture larger than the wedge, angle outside the range of the wedge, low beam quality; data lost by speed; scan speed and PRF units | 13, built |
| Coverage | Page that shows what the sound never reached, and why | 13, built |
| Library | Missing Evident, Eddyfi and Sonatest records; other makers where public data exists; filter by job and fit; computed wedges; steps to measure a wedge | 14, built |
| Materials | Duplex and more alloys with a source; speed against temperature; high-temperature wedges | 14, built; Rexolite has no public change per degree (decision 131) |
| Joints | Edge, flare-V, flare-bevel, compound bevel, backing strip, insert, repair weld, buttering, angular mismatch | 15, built |
| Joints | Cladding and overlay: two materials in one ray path | 15, built (2026-12-27) for a clad on the inside of a plate or straight pipe |
| Parts | Elbow, reducer, tee, heads, nozzle set-through, slip-on and socket flange | 15, built |
| Flaws | Transverse, toe, root and crater cracks, branched cracks; linear porosity, wormhole; undercut, concavity, overlap; service damage; roughness; flaw library | 15, built |
| Views | Beam path of an echo; A-scan axis in time or depth; end and merged views; colour palettes; linked zoom | 16, built |
| Analysis | Indication table with 3D; 12 dB drop; DGS; TOFD hyperbola; ligament; characterisation as a suggestion only | 16, built |
| Corrosion | 0° mapping, remaining wall, lamination and HIC | 17, built |
| TOFD | Parallel and offset scan, TOFD from phased array, removal of the lateral wave | 18, built |
| UT | Through-transmission, delay line, immersion, surface and creeping waves; transverse scan | 18, built; surface and creeping waves without signals (decision 156) |
| AUT | Zones along the bevel, strip chart, coupling check | 19, built; tandem zones as a group of their own (decision 159) |
| Imaging | PWI, PCI, SAFT, adaptive and immersion TFM; DDF; envelope | 20, built |
| Convenience | Wizard from part to scan plan; automatic offset and angles | 21, built |
| Training | Exam with a hidden flaw, questions with progress, badge for how far to trust a number, own readings beside ours | 21, built |
| Languages | French, Arabic, glossary, language of the report | 22, built as drafts |
| Validation | Real block, notches, TOFD tips, published cases | 23, needs the owner |
| Research | 3D beam field and signals of skewed and matrix probes; coarse-grain welds; 3D full wave; nozzle path in 3D; STEP and STL; POD; HTHA; guided waves and EMAT | 24 |

**Not taken over**

| In the document | Why not |
|---|---|
| Radians | No inspector sets a beam in radians. Asked for, it is a small change |
| Tables of standards, essential variables, acceptance levels | Paid documents. The document says the same |
