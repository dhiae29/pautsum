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
Phases 0 to 2 are written and wait for the owner's approval (2026-12-14). No code of the rebuild exists yet. Until phase 3 moves it, the old app is still in apps/ and packages/.
