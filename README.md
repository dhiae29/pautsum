# UltraSim NDT

A free, open-source ultrasonic testing simulator that runs in the browser: conventional UT, TOFD,
phased array (PAUT) and full matrix capture with the total focusing method (FMC/TFM).

> **Planning and training aid only.** Results are simulations. They do not replace a qualified
> procedure, calibration on real reference blocks, or the judgement of a certified inspector.
> This tool never gives accept or reject decisions on real components.

Not affiliated with or endorsed by any probe, wedge or instrument manufacturer.

## Status

UT, TOFD, PAUT and TFM pages work; some Phase 3 and 4 parts are open. See [ROADMAP.md](ROADMAP.md) for the plan, [AUDIT.md](AUDIT.md) for the review
of the v0 prototype, [DECISIONS.md](DECISIONS.md) for decisions, and
[docs/validation-report.md](docs/validation-report.md) for the current validation results.

The v0 prototype (all four techniques, simplified models) is kept in `index.html` as the reference
implementation and is served at `/legacy/` in the app until the new workspaces reach parity.

## Run it

Needs Node.js 20 or newer.

```
npm install
npm run dev          # development server
npm run check        # lint, type check, unit tests, build, end-to-end tests
```

The build in `apps/web/dist` is plain static files: host it anywhere. Browsers block this kind of page when the file is
opened directly (for example by double-clicking it on a USB stick), so it needs a web server. On your own computer,
`npm run build` then `npm run preview` is enough. A single-file version for USB sticks is planned (ROADMAP.md 9).
After the first visit it works offline. Nothing is sent anywhere: no accounts, analytics, web fonts
or third-party scripts.

## Layout

| Path | What |
|---|---|
| `packages/core` | Physics core. Pure TypeScript, SI units, no DOM. Every formula cites its source. |
| `packages/core/src/validation` | Validation cases, shared by the unit tests and the in-app Validation page. |
| `apps/web` | Preact app shell, i18n (English, French, Arabic with right-to-left), PWA. |
| `apps/web/e2e` | Playwright end-to-end tests. |
| `index.html` | v0 prototype (reference until parity). |

## Contributing

Physics changes need a cited source, a unit test with hand-checked numbers, and a validation case.
Library data: parameters only, with a source URL and the date checked. A missing value is `null`,
never a guess. Do not copy from commercial software, manuals, standards or copyrighted websites.

## Licence

Code: Apache-2.0 ([LICENSE](LICENSE)). Library data: CC BY 4.0 ([LICENSE-DATA.md](LICENSE-DATA.md)).
