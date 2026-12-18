# Plan

Version for approval, 2026-12-14. Spec: [SPEC.md](SPEC.md). Structure: [ARCHITECTURE.md](ARCHITECTURE.md).

Every phase ends the same way: all tests pass, I check the screenshots myself, short changelog entry, commit, and I show you the result. At the start of each phase I write its small steps into `docs/plans/`. I do not start the next phase while a check of this one fails.

## Phase 3: Foundation

**Builds:** old app moved to `legacy/`, new skeleton, design system, window with panels, units, save, open, undo, link, offline, CI.

**Done when**
- [x] The old app still opens from `legacy/`, and the tag `legacy-v1` is untouched
- [x] Panels dock, resize and keep their place after a reload
- [x] 40 mixed changes, 40 times undo, 40 times redo: same project as before
- [x] A saved file opens again with no difference. A broken file or one from a newer version gives a clear message and changes nothing
- [x] mm to inch and back changes no stored value
- [x] Everything works with the keyboard only; axe finds nothing serious; right-to-left layout holds
- [x] Opens without internet after the first visit

## Phase 4: Geometry and libraries

**Builds:** all components and bevels, DXF import, materials, probes and wedges with editor, search, CSV and JSON.

**Done when**
- [x] Every bevel type draws correctly for 20 sets of values each, also at the limits; outlines are closed and never cross themselves
- [x] Impossible values (root face thicker than the wall, gap below zero) give a reason in words
- [x] Every library record has a link and a date; records with missing values are marked and cannot be used silently
- [x] The one complete public pair (5L16-A1 on SA1-N60S) gives its nominal angle by ray tracing, or the difference is written down: 61.06° against 60° (VALIDATION.md)
- [x] Search answers within 50 ms with 2,000 records

**You check:** weld shapes and names.

## Phase 5: Rays and scan plan

**Builds:** ray model, delay laws, sector, linear, compound, conventional, pitch-catch, tandem, TOFD, skips, coverage, bevel check, 2D and 3D, first simple report.

**Done when**
- [x] All 24 ray cases in PHYSICS.md pass, with 23.25 and 46.16 degrees for Rexolite to steel first
- [x] Ray times agree with the 12 published test values of the open tool arim within 0.005 % (R18, R19)
- [x] Delay laws agree with a brute-force search within 1 ns
- [x] Coverage agrees with five cases worked out by hand, within 1 percentage point
- [x] TOFD: PCS, dead zones and depth from time agree with hand numbers
- [x] Dragging a probe with 8 groups stays at 60 frames per second on this computer: the app needs 6 ms for one move, and 16.7 ms is the limit. The test browser pauses by itself, also on an empty page, so the frames could not be counted

**You check:** one real job. Give me a joint you planned before, and compare.

## Phase 6: Beam and signals

**Builds:** beam field, flaws, A, S, B, C, D, E and TOFD views, noise, DAC, TCG, gates, sizing. Also a small, slow full-wave solver used only in tests: phase 6 needs it to check tips and the lateral wave. Phase 8 makes the fast one.

**Done when**
- [x] On-axis field of a round probe agrees with the exact formula within 0.1 dB (B03; B01, B04, B05, B07 and B08 pass too. B02, B06, B09 and B10 belong to methods that are not used)
- [x] Hole echoes against the back wall agree with the hand formulas within 0.5 dB through the whole chain (S05, S06)
- [x] TOFD: the two tip echoes have opposite phase, and lie 22.1 and 19.9 dB under the back wall in the 25 mm test plate (S15). The old version had no such check and its tips were far too strong
- [x] The lateral wave: better than planned. Its height comes from a formula, and our own full-wave test solver agrees within 0.5 dB (decision 56)
- [x] The mode-converted tip formula is settled (see risks), or those echoes stay switched off: they stay off, and the screen says so
- [x] 6 dB drop finds the length of a flaw wider than the beam, within 1 mm
- [ ] GPU and workers agree within 0.1 %: moved to phase 7. Phase 6 uses no GPU (decision 54)

**You check:** the signals as an inspector. This is the most important review of the project.

## Phase 7: FMC and TFM

**Builds:** element data, images per path set, sensitivity map, point spread, grid check, set-up A against B.

**Done when**
- [x] A point appears where it is, within half a pixel (S20)
- [x] Its size agrees with the calculated values within 2 % (S21)
- [x] A real recording of a 1 mm hole (open data, Velichko and Croxford 2018, CC BY 4.0) shows the hole at 20 mm, within 0.5 mm (S23)
- [x] The grid check gives the same loss as moving the grid step by step
- [ ] 64 elements, 512 x 512, 2 legs: under 1 s on the GPU (not measured: no GPU on this computer. The GPU sum agrees with the processor within 0.1 %)

## Phase 8: Full wave

**Builds:** 2D wave animation with sources, flaws and edges; used in lessons.

**Done when**
- [x] Surface wave speed within 0.5 % of 2997.8 m/s (W02)
- [x] Reflection and refraction agree with the exact values within 0.01 (W05, W06)
- [x] Less than 1 % comes back from the absorbing edges (W09)
- [ ] Preview (40 x 60 mm, 10 points per wavelength) plays at 30 pictures per second on this computer. **Not met here: about 10 M cell updates per second on the processor, no GPU to measure.** The exact run (15 points) shows progress and can be stopped
- [x] Without a GPU a smaller area still runs and says so

## Phase 9: Polish and release

**Builds:** full report, checklists, lessons, languages, speed, help, landing page, hosting.

**Done when**
- [x] Lighthouse 90 or more in every group, no console errors (mobile performance 90 to 93 on three runs: at the target, see VALIDATION)
- [ ] Works offline in Chrome, Edge, Firefox and Safari
- [ ] The report prints on A4 and Letter, also in Arabic (tests pass in Edge; PDF not looked at by eye)
- [x] French and Arabic texts read by an inspector, or left out of the release (left out: decision 88)
- Built later on 2026-12-18: checklists, guided lessons, help, landing page at `?about` (decisions 91 to 93)

**You decide:** hosting, name of the site, and the moment it goes public.

## What could go wrong

| Risk | What I do |
|---|---|
| Wedge data is not public | Editor and sharing of values by inspectors; missing stays empty |
| One published tip formula (wave changes type at the crack tip) looks wrong by a factor of 2.47 in the open code we compared with. Three checks of ours agree, but it may be a difference of definition | Read the 1983 paper, or ask its users, before these echoes are shown |
| Attenuation of "steel" differs more than ten times between published samples | The user chooses or types it. The preset names its sample. No value is called "steel" without a source |
| Echo heights cannot be checked against a real instrument here | Compare with published results, and with your own recordings if you have some |
| Some computers have no usable GPU | Worker version of every job, with a coarser picture |
| Safari needs a Mac | Playwright's WebKit for tests; a real Mac before release |
| Very large scope | Each phase is useful alone. After phase 5 the planner can already be used |

## What would help me, not urgent

1. Screenshots from BeamTool, OmniScan or Capture in `docs/reference-screens/`.
2. Dimensions you measured on your own V1 and V2 blocks.
3. One old scan plan with the company name removed.
4. Where FMC is in ASME V 2025, if you have the book.
