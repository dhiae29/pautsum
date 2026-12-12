# Working rules

- Source of truth for scope and order: ROADMAP.md. Update it when decisions change.
- Physics core in packages/core, no DOM. Units in SI inside the core (metres, seconds, Pa); convert only at the UI edge.
- Every formula: code comment with source, unit tests with hand-checked numbers, an entry on the Validation page.
- Library data: parameters only, with source URL and date checked. Missing value = null.
- Never copy from commercial tools, manuals, standards, or copyrighted websites.
- Never output accept or reject decisions on real components. Planning and training aid only.
- Performance: heavy maths in Web Workers or WASM, never on the main thread. Test on a low-end phone profile.
- i18n: no hard-coded user-facing strings. RTL must work.
- Before finishing a task: run lint, type check, unit tests and end-to-end tests; show results.
- Ask the user before decisions that are hard to undo (licence, name, hosting, big dependency, deleting existing work). Otherwise decide and record it in DECISIONS.md with the reason.
- When the roadmap is wrong or unclear, say so and propose a fix instead of working around it.

# Current state (2026-12-11)

- The v0 prototype `index.html` is the reference implementation until the new workspaces reach parity. Do not delete it. `npm run build` copies it to `/legacy/` without web fonts.
- Phase 0, 1a and 1b are on branch `phase-0-foundations`. Phase 1 is closed except the V1 holes and the V2 outline, which wait for dimensions from ISO 2400 and ISO 7963 (DECISIONS.md, 2026-12-11 Phase 1b). Phase 2 (TOFD) is delivered on the same branch (DECISIONS.md, 2026-12-11 Phase 2). The PAUT and TFM pages (Phases 3 and 4, first delivery) are on the same branch; what is still missing is listed under those phases in ROADMAP.md.
- Library coverage: COVERAGE.md. Blocks: packages/core/src/library/blocks.ts (sourced values only; unknown values are null).
- Node.js and git are installed. In each PowerShell call refresh PATH first:
  `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`
- Commands: `npm run lint`, `npm run typecheck`, `npm test` (also writes docs/validation-report.md), `npm run build`, `npm run test:e2e`, or `npm run check` for all. On this machine Playwright's Chromium download stalled, so run e2e with `$env:PW_CHANNEL='msedge'` (installed Edge).
- Validation cases live in `packages/core/src/validation/cases.ts`; they drive Vitest and the in-app Validation page. Never loosen a tolerance.
