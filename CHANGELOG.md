# Changelog

## Windows installer 0.2.0 (2026-12-27)

- New installer with everything built since 0.1.0. A broken address now gets a 404.

## Clad on the inside (2026-12-27)

- New under Component: a layer of another metal on the inside of a plate or straight pipe, with its own thickness, speeds and density. The beam bends at the bond line, and the bond line gives a small echo of its own.
- The clad is taken as even metal, fully bonded. Its grain is not shown, and the app says so.
- TFM, tandem, zonal, through-transmission, surface waves, skewed probes, the 3D beam field and full wave say that they do not know a clad.
- Project files have version 11. Older files open as before.

## Publishing (2026-12-27)

- The public site is offline. The code stays public.
- The files of the physics package and of the web app are grouped into folders. Only paths changed.
- The public site is updated only after all tests pass at GitHub. When one fails, the old site stays online.

## Cleanup (2026-12-26)

- Rules in CLAUDE.md that keep the code small and tidy. README and ARCHITECTURE describe what is built.
- Fixed: the desktop app answers "not found" to a broken address instead of an error.
- No file imports itself in a circle any more.
- A window is built only when it opens, and starts fresh each time: the numbers typed in a lesson go back to the first ones when the window closes.

## Published measurements and French sentences (2026-12-26)

- First comparison with measured echoes on steel, from a published page: within 1.6 dB before the focus, up to 4.2 dB too low from the focus on, with parts of the set-up not printed. At 45° with five depths of focus: 39 of 40 holes within 2.7 dB. Details: docs/VALIDATION.md.
- Seven French texts corrected.
- Changed: the reference hole behind DAC, TCG, ACG and the block holes stands where its echo is highest, as on an instrument, no longer on the axis of the beam. From 20 mm sound path on it changes by 0.5 dB at most in our examples; close to the probe by up to about 3 dB.

## French and Arabic words (2026-12-26)

- NDT words checked against published pages. Corrected in French: demi-bond, dédoublure, défaut d’alignement. Corrected in Arabic: نقص الانصهار. What is still open stands in docs/LANGUAGE_REVIEW.md.
- Fixed: the first project was called "New project" in every language.

## Safari engine (2026-12-26)

- The browser tests now also run in WebKit, the engine of Safari, on a Mac at GitHub. Results: docs/VALIDATION.md.
- Fixed: a panel could not be dragged to another place there.
- Changed: a project link is copied in the way Safari asks for.

## Faster full wave and dragging (2026-12-25)

- The full-wave preview on the processor plays about 8 times faster: about 29 pictures per second in Edge and 18 to 29 in Firefox on the owner's computer. The exact run gains as well. The physics is the same.
- Dragging a probe with eight groups takes about a quarter less time for each step.

## Firefox (2026-12-25)

- The browser tests were run in Firefox 162 for the first time. The app works there, also offline. Results: docs/VALIDATION.md.
- Fixed: in a report printed from Firefox, the headings of the groups stood apart from their tables. The report now has 2 pages there, not 4.

## STL, POD and three lessons (2026-12-25)

- Cut a 3D part: open an STL file, choose its unit, the way of the scan, up, and the place of the cut. The outline becomes the component. In the menu File and at the component.
- POD from own readings, in the menu Learn: type size and found or missed. It gives the curve, its lower 95 % limit, a50, a90 and a90/95. Nothing of it comes from the simulation.
- Three lessons: how weld grain bends a beam, the speed ratio for HTHA, and the speed of plate waves.
- STEP files are not read: save the part as STL or DXF.
- Fixed: a panel command given in the first moment, before the panels were there, was lost, and the next one changed the wrong panel.

## Echoes of turned beams (2026-12-25)

- Skewed probes and matrix probes now have echoes: walls and flaws are summed in 3D, at every place of the scan.
- Electronic skew of a matrix probe is a field of the group. The window "Beam in space" changes that field, and undo knows it.
- A crack across the weld gives an echo when the beam is turned by its skew.
- Focal laws of a matrix probe have a delay for each row, in the CSV file and in the report.
- The surface and the far wall must be level. Not together with dynamic focusing, or with a scan the way of the beam: the app says so.
- It takes time: about 20 seconds for a few beams, a minute or more for a full sector. The app shows how far it is.

## Beam in space (2026-12-23)

- New window "Beam in space" in the menu View: one beam in 3D, cut upright along the beam and level at any depth, with its size in both directions.
- Matrix probes can turn their beam sideways there. The window shows from which skew on a side lobe is stronger than the beam.
- Dual probes with a roof angle: what one half sends and the other half hears.
- Not yet: echoes of flaws for skewed and matrix probes. The skew chosen in the window is not stored in the project.

## Research and readings (phases 23 and 24, 2026-12-23)

- Seven research topics, a small test each, and a yes or no: docs/research/PHASE24.md. Nothing of it is in the app yet.
- A sheet for readings on a real block: docs/OWNER_READINGS.md. The comparison itself waits for the readings.

## Languages (phase 22, 2026-12-23)

- French and Arabic, as drafts: no inspector has read them yet, and the app says so. Choose View, then Language. Arabic runs from right to left.
- The report has a language of its own, on paper and in Word.
- Glossary: 49 terms in English, French and Arabic, with their meaning. In the menu Learn.
- Names and notes of the built-in library are translated too. Titles of standards stay as published.

## Help and training (phase 21, 2026-12-23)

- Wizard: from the part over the weld and the probe to a scan plan. It looks for offset, elements and legs that leave no gap, or says that gaps remain. Also as "Find offset and angles" in the groups.
- Exam: the app hides a flaw, or none, in a copy of your project. You find it with your own plan and write down what and where. Only then it is shown, beside your answer.
- Practice questions: eight topics with new numbers each time, the formula after the answer, and your progress.
- "How sure?" beside coverage, signals, TFM and full wave: what the model was checked against, and what not.
- Own readings: type what your real instrument showed beside a kept echo, and see how far the app is from it. In the report too.
- New menu: Learn.

## Imaging (phase 20, 2026-12-23)

- Four ways to add up the element data of a TFM group: TFM, PCI (phase only), PWI (flat waves at the angles you type) and SAFT (each element by itself).
- Envelope on or off: see the wave itself.
- A probe that leans or stands higher than typed: see how the echoes move. Adaptive: the array finds angle and height from the echo of the surface and puts the picture right. A flat surface only.
- Dynamic depth focusing (DDF): beams of an array can focus at every depth while they listen.
- New template: adaptive TFM in water. New example record: water path for 64 elements.

## Zonal scan (phase 19, 2026-12-23)

- A new kind of group for arrays: the fusion face is cut into zones, and each zone gets one beam. The app chooses its elements, angle and focus, so that it meets the face at the angle you ask for.
- Strip chart: one strip for each zone with the height and the place of the echo, and a strip for the contact of the probe.
- Contact lost: type how much and where, and see that a quiet strip there says nothing.
- Warnings for zones without a beam and for zones met at another angle, such as an upright root face.
- New template: zonal scan.
- Fixed: the weld was hatched as "not reached" when no group counts for the coverage.

## More techniques (phase 18, 2026-12-23)

- Through-transmission: two probes that face each other. A flaw takes sound away.
- Surface and creeping waves: speed, path along the surface and where the cap ends it. No signals yet, and the app says so.
- Beam along the weld, for flaws that lie across it. The section, the signals and the 3D view turn with it. The weld is taken as ground flush.
- Scan the way of the beam: parallel scan for TOFD, and for one beam. The flaw is worked out again at every place.
- The lateral wave of TOFD can be taken off.
- TOFD and pitch-catch with two arrays.
- Water path and delay line as example records, and a warning when that way is too short for the wall.
- New templates: immersion, through-transmission, scan along the weld.
- Fixed: a pitch-catch pair at 0° without a wedge sent its sound half a crystal beside the drawn place.

## Corrosion (phase 17, 2026-12-23)

- Two parts without a weld: plate and pipe.
- Wall map: for groups that look straight down, the depth of the first echo in gate A over the whole scan, with the smallest wall and its place, the share under your own limit and the share without an echo.
- A new template: pipe wall with a 0° array and one corroded area.

## Views and analysis (phase 16, 2026-12-23)

- The way of the sound to an echo is drawn in the cross-section, with a mark on its place: for mark 1, or else for the highest echo in gate A.
- The sound path axis can count sound path, depth or time. "Zoom to the marks" zooms all pictures of the group together.
- New pictures: end view (highest echo of the whole scan in the cross-section) and all groups together.
- Three colour scales for echoes: rainbow, even brightness and grey ("Switch echo colours" in Ctrl K). They hold for TFM too.
- Indications: a table of every echo over gate A in the scan, with place, length, height in the wall, distance to the surface and a suggestion where to look. An echo can be kept: it then stands in the report, in Word and in the 3D view.
- Sizes by 6 or 12 dB drop.
- DGS as a fifth distance correction, with the equivalent flat reflector in the readings.
- TOFD image: the curve of a single point through mark 1.
- Project files are now version 10. Older files open as before.

## Parts and flaws (phase 15, 2026-12-23)

- New parts: pipe to elbow (outside or inside of the bend), reducer, tee and vessel head; edge joint; slip-on and socket weld flange. Elbow, reducer, head and flanges are also round in the 3D view.
- New welds: compound V, flare V, flare bevel, edge weld.
- For every butt weld: backing strip, buttering, a repair, and an angle between the plates. They stand folded away under the weld and are not in the report when they are not used.
- 13 new flaws: toe, root, crater, transverse and branched crack, undercut, concavity, overlap, porosity in a line, wormhole, corrosion or erosion, lamination, stepwise cracking. Lack of fusion can also lie on the buttering or in a repair.
- Roughness of crack faces: it lowers the mirror echo, in the signals and in TFM.
- Flaws whose echo comes from a simplified shape say so on the screen and in the report.
- Own list of flaws on the device, to use in other projects.
- Clock positions for every part with a weld round a pipe.
- A drawing whose outline is worked out in several pieces no longer shows a hole.
- Project files are now version 9. Older files open as before.

## Library, wedges and temperature (phase 14, 2026-12-23)

- 33 Sonatest arrays and 58 of their wedges, from the public pages of the maker. The pages give the wedge angle, its speed and outside sizes, but not the height of the elements, so these wedges are marked as not complete.
- New materials with a source: steel AISI 1018, X40H, S45 and SCM420, super duplex SAF 2507, and the wedge plastics Torlon, Vespel and Ultem.
- New window "Wedge from numbers": a wedge worked out for the probe and the angle, or the angle and height of a real wedge from the echoes of its own face.
- Speeds at another temperature, for the material and for the wedge, from the change per degree in the record. Where it is not known, the app says so and changes nothing.
- Library filter: only what the technique of the group can use.
- Project and library files keep their version. Older files open as before.

## Set-up and warnings (phase 13, 2026-12-23)

- Pulser and receiver of each group, under Signals: pulse width, high-pass and low-pass filter, rectification, range. Apodisation (Hann, Hamming) and elements that do not work, under Groups. They change the signals; dead elements, pulse width and filters also change the TFM picture.
- Surface loss of the part and transfer correction, and ACG as a fourth distance correction.
- PRF, averages and sampling rate, with the shots for one place, the highest PRF without ghost echoes and the highest scan speed.
- New warnings, each with a remedy: PRF too high, scanning too fast (with the share of places without data), sampling rate low, transfer correction not equal to the loss, elements that do not work, aperture or sound beside the wedge, beams outside the range of the wedge, focus beyond the near field, filter or pulse width that does not fit the probe, range too short.
- Coverage: a list of what the sound does not reach, with place, share and the reason.
- Units: scan speed in mm/s, m/min, in/s or ft/min, and PRF in Hz or kHz. US now shows the scan speed in in/s.
- Project files are now version 8. Older files open as before.

## Job data (phase 12, 2026-12-23)

- New first step "Job": client, job number, revision, reviewer, codes and standards, welding process and position, access, scan time.
- List of 22 codes and standards: number, edition, title, link to the publisher and the day we looked. No text and no limits from them. Any other code or procedure can be typed. For four ASTM practices the edition is not confirmed, and the app says so.
- Access: one or both sides, one or both surfaces, and up to eight obstructions. Where the probe would touch one, its beams are left out of the drawing, the coverage and the signals, and Checks says why.
- Flaws to think of for the chosen welding process, each with its public source.
- Clock position of a flaw on a girth weld: shown, and it can be typed.
- Own list of pipe sizes on the device, under Component.
- Report: logo, job data, reviewer, checklist, clock position, scan time and, when switched on, the focal laws. Same content in Word.
- Changing the name or the job texts no longer works out the echoes and the coverage again.
- Project files are now version 7. Older files open as before; an older app says that the file is newer.

## Calibration blocks (phase 11, 2026-12-22)

- New window "Calibration blocks" (View menu, Ctrl K): six blocks to start from, with side-drilled holes, flat-bottomed holes, notches, TOFD, a curved surface, and the outside shape of a V1 type block.
- Make a copy and change its shape, sizes, holes and notches. What cannot be made is refused, with the reason. Blocks stay on the device and can be saved to a file and opened again.
- Workshop drawing from the front and from above, with sizes and a table of all holes and notches. Print it or save it as SVG.
- "Calibrate on this block": an instrument with wrong settings, to be put right step by step: speed, wedge delay, sensitivity, TCG and encoder. It uses the active group and its beam. A calibration report can be printed.

## Units (phase 10, 2026-12-22)

- View, "Choose units and decimal sign": Metric, US or your own list. Length in mm, cm, m, inch or feet; speed, time, frequency, density and loss in other units too (decision 111).
- Decimal point or comma, and inches as fractions where they are exact, such as 3 1/8.
- A unit typed with a number always counts: "5.92 km/s", "1/2 in", "500 kHz".
- US now shows speed in in/µs, density in lb/in³ and loss in dB/in. Only the length changed before.
- The chosen button in Checklist, Lessons and Units is now clearly marked.

## Word report and report templates (2026-12-22)

- Report: "Save as Word file". It holds the same content as the printed page.
- Report templates: choose the title lines, the drawing and the parts. The template counts for print, PDF and Word. Templates stay on the device and can be saved to a file and opened again (decision 109).

## Path, time and angle at the pointer (2026-12-22)

- Point at a beam of the active group: its angle, leg, sound path, and time there and back, counted from the surface (decision 108). Two probes show no time.
- The chosen beam stands out more; the others are fainter.
- Index, Depth and Scan are named on the section, the 3D view and the pictures.

## Lap joint (2026-12-22)

- New component "Lap joint": two overlapping plates with a fillet at one end or both, and a template for it. The gap is air: sound changes plate only through weld metal (decision 106).
- Full wave: plates that only touch are kept apart in the grid. Before, a fillet on a T joint was calculated as if the plates were one piece.
- Full wave: the probe pushes only the plate it stands on.

## Compare techniques (2026-12-22)

- New window "Compare techniques" (View menu, Ctrl K): TFM, linear, sector and compound side by side, with a drawing and the numbers of each (decision 107). The project does not change.

## Calibration blocks, technique comparison, Word report: the parts underneath (2026-12-22)

No new screens or buttons yet.

- Calibration block record with holes and notches; impossible shapes are refused (decision 103).
- Numbers to compare FMC, linear, sector and compound on the same part (decision 104).
- Report templates and a Word export (decision 105). The printed report has the same content as before.

## Themes (2026-12-22)

- Four themes: Dark, Light, Clear flow, Dense (decision 102). View menu and Ctrl K: "Switch theme". Saved per device.
- Clear flow is roomier with larger type. Dense is tighter with smaller type, so more fits on screen.
- Narrow windows: 3D view and Full wave stay tabs in Signals below 1280 px (decision 101).
- Tests: accessibility check runs in all four themes; the choice survives a reload. `design-mockups/` is skipped by Prettier.

## All views open (2026-12-22)

- 3D view and Full wave open as panels at start (decision 100). The saved layout resets once.

## Layouts, probe warning, narrow panels (2026-12-22)

- View menu and palette: layouts Plan, Analyse, TFM, Teach (decision 98).
- Checks warns when probe or wedge values were typed over their source (decision 99).
- Narrow windows: step values no longer wrap one letter per line; number boxes shrink instead of clipping their unit.

## Square cap (2026-12-22)

- Weld cap shape: round or square (decision 97). Project file version 6; older files open as before.
- A taper whose slope meets the weld now says "move the taper start" instead of a general shape error.

## UI fixes (2026-12-19)

- Step list: values wrap instead of cutting off.
- Tablet: step buttons stay on one line ("Probe and wedge").
- Command window: a command that moves the focus runs after the window gives the focus back. Fixes the flaky "works with the keyboard only" test.

## Windows installer (2026-12-19)

- `desktop/`: Electron wrapper and NSIS installer for the web app. Works with no internet. Unsigned (decision 96).

## Hosting: GitHub Pages (2026-12-19)

- Live at https://dhiae29.github.io/pautsum/ (decision 94). The public page is at `?about`.
- Deploy workflow `pages.yml`: runs when `PAGES_ENABLED` is `true`. Build adds `404.html` and `.nojekyll`.
- Checked in the built-in browser: app and `?about` load; all app files return 200 from the site itself.
- Repository is public. Visitor access logs are kept by GitHub, not by the app.
- Public page wording updated: the app sends nothing and tracks nothing; GitHub keeps its own access logs (decision 95).

## Rebuild, Phase 9: checklist, lessons, help, landing page (2026-12-18)

- Checklist of set-up values for UT, PAUT, TOFD and TFM, from the project. Values not set are shown as not set. Your clause and your limit are saved in the project file.
- Five guided lessons: Snell, near field, TOFD, skips, TFM path sets. Each shows its model level, and works with your numbers.
- Help and limits window, with links to the lessons and the checklist.
- Public page at `?about`: what the app is, that it is for planning and training only, and that nothing is sent.
- Two new formulas, leg length and skip spacing, with golden tests.

## Rebuild, Phase 9: Release checks (2026-12-18)

- Faster start: the library window and the desk layout load on first use. Mobile performance: 90 to 93 on three runs (was 80).
- Report prints on A4 and Letter, and in Arabic layout (automated test). Checked in Edge only.
- Lighthouse: accessibility, best practices and SEO are 100 on desktop and mobile. No console errors.
- French and Arabic texts are not in this release. The app is English for now (decision 88).
- Not built yet: checklists, guided lessons, help, landing page (decision 90).

## Rebuild, Phase 8: Full wave (2026-12-16)

- New panel "Full wave": a 2D elastic wave (P and SV) in the part, with the beam of the active group, its echoes from faces, holes and cracks. Labelled "Full-wave 2D" on screen, with the 2D caveat.
- Preview and exact run, play, pause, stop, and speed, L part or T part pictures.
- Runs in a worker. A GPU is used when the browser has a real one; a software GPU is only checked against the processor.
- Without a GPU the area is smaller, and the page says so.
- Checked: surface wave speed, plane-wave reflection on a free surface and water to steel, absorbing edges (PHYSICS.md section 10, W02, W05, W06, W09).
- Not met here: 30 pictures per second on the preview. The processor does about 10 M cell updates per second and there is no GPU to measure. See `docs/VALIDATION.md`.

## Rebuild, Phase 7: FMC and TFM (2026-12-15)

- New group kind TFM, with the template "Plate, TFM". Choose a frame, a pixel size and one of 21 path sets (direct, half skip, full skip).
- The picture is worked out from element data of the signal model, on the GPU when the browser has one, else on all processor cores. Two set-ups can be shown side by side.
- Path sets: each with a small drawing and its level in the weld. Sensitivity map for a hole or a flat flaw at your angle. Spot size map.
- Grid check: the loss for your pixel size, against a limit you type (starts at 2 dB).
- The TFM frame is drawn on the section. Coverage does not count TFM groups.
- Checked against S20 and S21, our own tests, and a real recording of a 1 mm hole (S23, open data): the hole comes out at 19.78 mm against 20 mm. See `docs/VALIDATION.md`.
- Faster: a part with a curved outline is found inside or outside many times quicker.

## Fixes after the review of phase 6 (2026-12-14)

- The echo of a round hole has a number at every size and frequency. Before, 54 library probes of 7.5 MHz and more gave no signals.
- A beam that misses the part no longer stops the sound field. After any crash the page says so, and the next change starts again.
- The same project changed in two tabs: both versions are kept.
- 6 dB drop measures one flaw, not everything between two flaws.
- Own library records with the same name in one file are all kept.
- The place slider and the axis of the pictures show the same number, also when no step lies in the middle.
- C-scan and D-scan of a long weld take about half the time.

## Rebuild, Phase 6: beam and signals (2026-12-14)

- Flaws: crack, lack of fusion, lack of penetration, notch, porosity, slag, side-drilled hole, flat-bottom hole. Type their numbers or drag them on the drawing.
- Signals: A-scan, S-scan, E-scan, B-scan, C-scan, D-scan and TOFD image. Gates I, A and B, gain, DAC or TCG, grain noise. Two marks for depth and height, and the length by 6 dB drop.
- The sound of one beam and the echoes can be shown on the drawing.
- The models are checked against hand formulas, a published curve and our own small full-wave solver: `docs/VALIDATION.md`. They are not yet compared with real steel. The page says so.
- Echoes that change their wave on the way are not shown. Skewed probes and curved or annular arrays give no signals, and the page says why.
- Fixed: a weld that is ground flush (cap height 0) gave wrong beams in phase 5.

## Rebuild, Phase 5: rays and scan plan (2026-12-14)

- Up to eight groups: sector, linear, compound, one beam, single probe, pitch-catch, tandem and TOFD. From any face, with skew, focus and several legs.
- Beams on the drawing, to scale. A probe is dragged on the drawing. Every beam has its sound path, its angle and the share of energy that stays the same wave at each wall.
- Coverage of weld and HAZ, with the missed places in stripes, and the angle of the beams on the fusion faces.
- Numbers with a "?" button: formula, values, source and test.
- Warnings: grating lobe, changed wave, beams that the wedge cannot make, missing values.
- 3D view, six templates, focal laws as CSV, drawing as PNG, and a report to print or save as PDF.
- Model level 1, rays. No beam width and no echoes yet. The page says so.

## Rebuild, Phase 4: geometry and libraries (2026-12-14)

- 15 components: plate, pipe with girth or long weld, counterbore, two thicknesses, T, Y and K joint, nozzle set-on and set-in, shaft, bolt, stud, flange, forging. 13 weld types. Each drawn to scale as closed outlines of lines and arcs.
- A component from a DXF drawing: lines, arcs, circles and flat polylines. Anything else is refused by name.
- Library with 214 probes, 87 wedges and 47 materials. Every record has a link and a date, or says that it is an example. A number that the source does not give stays empty, is marked, and shows up in Checks.
- Search, filters, own records, CSV and JSON in and out. A wrong row is named by its line, and the others come in.
- Files and projects of the first version open and are converted.
- Still no simulation. The page says so.

## Rebuild, Phase 3: foundation (2026-12-14)

- New app from zero, in `packages/core`, `packages/render` and `apps/web`. The old app is complete in `legacy/` and still builds there.
- Window with panels that move, resize and keep their place. Dark and light. Command list on `Ctrl K`.
- Section drawing to scale: plate with a single-V weld. Type on the dimension lines, drag a label, or use the arrow keys.
- mm and inch. Reads `12,5`, `1/2"`, `3 1/8 in` and Arabic digits. A wrong or impossible value gives a reason in words.
- Undo and redo, projects on the device, project file, link that holds the project.
- Tablet layout with large keys, read-only phone view, right-to-left layout, works without internet.
- No simulation yet. The page says so.

## Rebuild, Phase 2: plan, waiting for approval (2026-12-14)

- New: `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/PLAN.md`, `docs/DECISIONS.md` and a short `CLAUDE.md`.
- New: three clickable designs in `docs/design/mockups.html`, dark and light, tested in Edge.
- No change to the app.

## Rebuild, Phase 1: research (2026-12-14)

- New in `docs/research/`: competitors, videos, physics with 69 test cases, standards, probe data sources.
- 32 values from the physics file were recomputed with separate code; all agree.

## Rebuild, Phase 0: audit (2026-12-14)

- The old version is tagged `legacy-v1`.
- New: the rebuild brief (`docs/REBUILD_BRIEF.md`), the audit (`docs/AUDIT.md`) and screenshots of every screen.
- No change to the app.

## 0.7.0 (unreleased): one-file version (2026-12-13)

- `npm run build` also writes `release/UltraSim-NDT.html`: the whole tool in one file that opens with a double-click.
- The same file runs as a page on claude.ai; saving a UT setup there goes through the host.
- The settings page address is now `#options` (`#settings` is reserved on claude.ai).

## 0.6.0 (unreleased): PAUT and TFM pages (2026-12-12)

- New PAUT page: linear array in contact, on a wedge or through water; sector and linear scans; focusing at a sound path, a
  depth or a vertical line; scan image in the cross-section, A-scan and gate for one beam, beam map, grating-lobe warning,
  second leg.
- New TFM page on the same set-up: image, position and −6 dB size of each flaw's spot, cost and time on this device.
- Core: Fermat rays through the wedge, focal laws through the wedge, transmission and skip losses, and ten new validation cases.
- The full matrix takes half the memory, and the TFM sum is about 3 times faster (64 elements, 200 × 200 pixels: 1.8 s here).
- Side-drilled holes read at their near edge in TOFD, PAUT and TFM too.

## 0.5.0 (unreleased): fixes from the full audit (2026-12-12)

- Fix: number fields no longer change the number while you type (25 became 55 when the minimum was 5). Values inside the
  limits apply at once; leaving the field applies the nearest allowed value. The limits are translated and not rounded.
- Fix: the echo of a side-drilled hole is timed to its near edge, not its centre (Ø3 mm hole: 73.5 mm, was 75.0 mm).
- Fix: a setup file with a value the app cannot use is refused with a message. It could freeze the UT page.
- Fix: UT and TOFD settings survive a change of tab.
- Fix: the A-scan and D-scan are cleared when the set-up is impossible, instead of keeping the previous image.
- Fix: clicking the same example twice gives the same gain, and later edits no longer change the gain.
- Fix: holes and flaws stay inside a plate made thinner, and return to their depth when it is made thicker again.
- Fix: the TOFD dead-zone warning uses the depth read from time, so it also covers off-centre flaws.
- Fix: TOFD needs no block length: any PCS up to 1000 mm works, so walls up to 200 mm can be set up.
- Fix: TOFD grain noise covers the whole scan with the same density at every PCS and scan length.
- Fix: an angle probe at 0° shows the back wall with longitudinal waves, and warns that shear waves do not exist at 0°.
- Faster: the D-scan image is rebuilt only when the data or the gain changes; the DAC is sorted once, not per sample;
  workers compute only the newest request while a slider moves.
- README: the built site needs a web server. Opening the file directly shows a blank page.
- Removed unused code: `Limits`, `WEDGE_DENSITY_FALLBACK`, `freeSurfaceNormal`, `PLANNING_AID_ONLY`. UT and TOFD now
  share one worker hook (`useWorker.ts`).

## 0.4.0 (unreleased): Phase 2, TOFD

- Core: TOFD timing with wedge delay t0 throughout; pulse duration from the Gaussian pulse model (−20 dB
  width); lateral-wave and back-wall dead zones; depth step per sample; D-scan hyperbola for points off the
  pair centre; back-wall shadowing by a crack over the first Fresnel zone; lateral-wave shadowing by a
  surface-breaking crack; two-way piston directivity of the effective crystal width.
- 7 new validation cases (pulse duration, dead zones, depth resolution, hyperbola, D-scan arc apex, back-wall
  shadow, surface-breaking crack). 51 pass, 0 fail, 2 planned.
- TOFD workspace: probe pair, part and flaw editors; cross-section with beams, paths and shaded dead zones;
  RF A-scan with LW/BW/MC markers and expected phase; grey D-scan with a hyperbola cursor and depth scale;
  signals at the scan position; true versus measured flaw depth, showing the off-centre error. Worker thread.
  English, French and Arabic.
- Fix (AUDIT P6, P8, P12): a crack reaching the back wall now hides the back-wall echo; directivity comes from
  piston theory, not a fixed Gaussian; dead zones come from the pulse model, and there is now a back-wall dead
  zone. The phase rule cites a published source (AUDIT item 5).
- Cursor depths past the back wall are labelled as such.

## 0.3.0 (unreleased): Phase 1b, library, blocks and geometry

- Core: probe and wedge library schema (contact, angle, linear array, wedge), generic builders, five seeded
  records (three generic, Evident 5L64-A32 and SA32-N55S as seed / needs-geometry), and a checker for
  duplicates, sources and dates, ranges, aperture against (n − 1)·p + w, wedge-to-case links, and pitch against
  the wedge wavelength (warning).
- Core: rectangular crystals: near field with the published k table, exact on-axis field, sinc directivity,
  beam spread.
- Core: 2D profiles of lines and arcs, with plate, step-wedge and V1 (R100 end) generators; checks for closure,
  self-intersection and area; specular ray tracer.
- Core: the A-scan engine accepts any crystal shape and any profile (ray-traced echoes).
- 8 new validation cases (7 pass, V2 planned). 44 pass, 0 fail, 3 planned.
- UT workspace: block picker with source notes, library picker with missing-value warnings, round or
  rectangular crystal, V1 example, save and load setup as JSON. English, French and Arabic.
- Fix: a DAC point could be recorded from the previous A-scan while a new one was still computing (slow
  devices). Recording now waits for the current trace. The A-scan is no longer recomputed for gain, gate or
  DAC edits.
- Blocks: V1 slot and section sizes, hole options (1.5 or 3.0 mm; V2 1.5 or 5 mm), V2 thickness options,
  scales and tolerance, from supplier pages. New material: calibration-block steel (ISO 7963 check values,
  marked unverified).
- Fix: the core package is marked side-effect free, so validation cases no longer ship in the main bundle.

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

## Print fix and Firefox check (2026-12-19)

- Report printed on a dark page with dark text. Fixed: print uses white paper and black ink.
- Firefox 162.0.1 checked (headless screenshots of home and `?about`).
