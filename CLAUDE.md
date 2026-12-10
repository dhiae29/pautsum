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

# Current state (2026-12-10)

- The existing prototype is a single file, `index.html` (UT, PAUT, TOFD, TFM in one inline script). It is the reference implementation until the refactor in AUDIT.md is approved. Do not delete it.
- Phase 0 is in progress. AUDIT.md lists findings and the proposed refactor; it is waiting for the user's go-ahead.
- This machine has no Node.js and no git yet. Until they are installed, the characterization tests run in a browser: `powershell -File tests/build-characterize.ps1`, then open `tests/characterize.html`.
