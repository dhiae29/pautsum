# UltraSim NDT: rules

Free UT, PAUT, TOFD and TFM scan planner and simulator for inspectors. Runs in the browser, also offline. The owner is an NDT inspector: ask them about physics and workflow. Use short, simple English.

**Read first:** docs/SPEC.md (what), docs/ARCHITECTURE.md (how), docs/DESIGN_SYSTEM.md (look), docs/PLAN.md (order), docs/DECISIONS.md (why). Full brief: docs/REBUILD_BRIEF.md.

## Work
- Phases in the order of PLAN.md. Stop after each one and show: what works, test results, screenshots you checked yourself, what is next.
- A phase ends with passing tests, a short CHANGELOG.md entry and a commit.
- Never delete old work without asking. The old version is the tag `legacy-v1`.
- Ask only when blocked: numbered questions, 10 at most. Otherwise choose and write it in docs/DECISIONS.md.
- Ask before anything hard to undo: name, licence, hosting, going public.
- Check the current version of a library before you install it.

## Physics
- No decorative animation shown as simulation. Every view names its model level.
- Every formula has its source in a comment, a golden test and a line in docs/VALIDATION.md. Never loosen a tolerance.
- SI inside, mm or inch only on screen.
- Heavy work runs off the main thread.

## Data and law
- Copy nothing from commercial tools, manuals or standards: no logos, names, icons, pictures, colours, text or licensed file formats.
- Standards by clause number only. Users type their own limits.
- Library records: parameters, link, date. Missing value = null and a warning. Never guess a number.
- Never say accept or reject. The app says it is for planning and training only.

## Code
- `core` and `physics` have no screen code. No text in code: use the translation files. Right-to-left must work.
- No outside requests, no tracking.
- Before you finish: `npm run check` (lint, types, unit tests, build, browser tests).
- On this computer, Windows PowerShell: refresh PATH first, and use the installed Edge for browser tests:
  `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User'); $env:PW_CHANNEL='msedge'`

## State
**Now (2026-12-23):** the owner's full specification is compared with the code (SPEC.md, section L) and planned as phases 10 to 24 (PLAN.md, part 2). Phase 10, units, is built: `packages/core/src/units.ts`, `apps/web/src/UnitsWindow.tsx`, profiles in `ui.ts`. Phase 11, calibration blocks, is built: `packages/core/src/library/blocks.ts`, `packages/physics/src/calibrate.ts`, `apps/web/src/BlocksWindow.tsx`, `BlockDrawing.tsx`, `Calibration.tsx`, `blocks.ts`. Phase 12, job data, is built: `packages/core/src/job.ts`, `library/codes.ts`, `apps/web/src/JobForm.tsx`, `PipeSizes.tsx`; access limits act in `planGroup` (`beams.ts`). Phase 13, set-up and warnings, is built: `packages/physics/src/pulser.ts`, `setup.ts`, `missed.ts`, `apps/web/src/missed.ts`, fields in `FlawPanels.tsx` and `GroupPanels.tsx`. Phase 14, library, is built: `packages/physics/src/wedgeMaker.ts`, `atTemperature` in `records.ts`, `apps/web/src/WedgeWindow.tsx`, `Temperature.tsx`. Phase 15, parts and flaws, is built: `packages/core/src/joints.ts` (edge, flare), fittings in `butt.ts`, flanges in `lap.ts`, `EXTRAS` in `parts.ts`, new kinds and `SIMPLE_FLAWS` in `flaws.ts`, roughness in `echo.ts` and `elements.ts`. Phase 16, views and analysis, is built: `packages/physics/src/analyse.ts`, `packages/core/src/indications.ts`, `apps/web/src/Indications.tsx`, end view in `views.ts`, DGS (`isDgs`) in `signals.ts`, colour scales in `packages/render/src/scans.ts`. Phase 17, corrosion, is built: parts `plain-plate` and `plain-pipe`, wall map (`mapsWall`, `firstInGate`, `wallNumbers`) in `views.ts`. Phase 18, more techniques, is built: `packages/core/src/along.ts` (`seenBy`, `inSeen`: the section a group looks at), `packages/physics/src/techniques.ts`, `throughEchoes` in `echo.ts`, scan the way of the beam (`each`) in `signals.ts`, `drawnOf` in `apps/web/src/plan.ts`. Phase 19, zonal scan, is built: `packages/physics/src/zones.ts`, `zonal` in `beams.ts`, strip chart in `scanPlots.tsx` (`shift` and `contact` in `views.ts`). Phase 20, imaging, is built: `packages/physics/src/imaging.ts` (`imageRows`: TFM, PCI, PWI, SAFT; `foundSurface`), `standsOf` and `realArray` in `tfmJob.ts`, DDF (`deep` in `echo.ts`, `deepOf` in `probe.ts`). Phase 21, training, is built: `packages/physics/src/autoPlan.ts`, `questions.ts`, `packages/core/src/exam.ts`, own readings in `indications.ts`, `apps/web/src/Wizard.tsx`, `exam.ts` (the only place of the hidden flaw), `ExamWindow.tsx`, `Questions.tsx`, `Trust.tsx`. Next: phase 22. All commits since `9fdf6c2` are local.
Themes (2026-12-22): four looks, Dark, Light, Clear flow, Dense; each is one token list in `apps/web/src/styles.css` (decision 102); "Switch theme" in View and Ctrl K. Local only, not pushed after `9fdf6c2`; `design-mockups/` holds rejected mockups, skipped by Prettier. Phase 9 (2026-12-18): release checks pass in Edge (Lighthouse, print tests). Checklist, lessons, help and landing page at `?about` built (decisions 91 to 93). Left out: French and Arabic texts (decision 88). Not tested: Firefox, Safari. Not tested: Firefox, Safari. Phase 8 (2026-12-16): full wave, 2D, in the "Full wave" panel. W02, W05, W06, W09 pass. Open: 30 pictures per second on the preview not met on the processor; GPU speed not measured here (no GPU). Hosting (2026-12-19): live on GitHub Pages at https://dhiae29.github.io/pautsum/ (decision 94), repo public. Licence (Apache-2.0) and site name (UltraSim NDT) confirmed; `?about` wording updated (decision 95). Pane-only service-worker error noted in VALIDATION. Next: decide on the unbuilt phase 9 items; no public step without the owner. Phase 7 (2026-12-15): FMC and TFM, S23 passes. The owner approved the plan and asked to go on without waiting; still ask before anything public or hard to undo.
Where things are: checklist `packages/core/src/checklist.ts`, lessons formulas `packages/physics/src/lessons.ts`, screens `apps/web/src/Checklist.tsx`, `Lessons.tsx`, `Help.tsx`, public page `Landing.tsx` (at `?about`); full wave `packages/physics/src/wave.ts`, `waveScene.ts`, `waveGpu.ts`; on screen `apps/web/src/wave.ts`, `wave.worker.ts`, `WavePanel.tsx`; outlines `packages/core/src/geometry.ts`, `section.ts`, `butt.ts`, `corner.ts`, `solids.ts`; limits and units of every field `fields.ts`; first values `parts.ts`; project file `project.ts`; library `library/`; groups `groups.ts`, templates `templates.ts`; flaws `flaws.ts`; rays, laws, coverage and warnings `packages/physics/src/` (start at `beams.ts`); signals same folder (start at `signals.ts`, then `echo.ts`, `field.ts`, `views.ts`); drawing `packages/render/src/section.ts`, `beams.ts`, `scans.ts`; signals on screen `apps/web/src/signals.ts`, `SignalsPanel.tsx`, `scanPlots.tsx`; 3D `apps/web/src/SpaceView.tsx`; TFM `packages/physics/src/elements.ts`, `tfm.ts`, `tfmGpu.ts`, `tfmMaps.ts`, `tfmJob.ts`, on screen `apps/web/src/tfm.ts`, `tfm.worker.ts`, `TfmPanel.tsx`; commands and shortcuts `apps/web/src/commands.ts`; texts `apps/web/src/i18n/en.json`. Windows installer: `desktop/` (Electron, outside the workspaces; build with `npm run dist` there). The old app is in `legacy/`; do not change it.
