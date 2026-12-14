# UltraSim NDT, old version

> Kept for reference. It is no longer developed. Open `UltraSim-NDT.html` (last build) or `index.html` (first prototype) with a double-click. To build it, run the commands below inside this folder.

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

`npm run build` makes two versions:

- `release/UltraSim-NDT.html`: the whole tool in one file. Double-click it to open it in a browser; no server and no internet
  needed. It can be copied to a USB stick or sent by message. It does not contain the v0 prototype.
- `apps/web/dist`: plain static files for a web host. Browsers block these when opened directly from disk, so they need a web
  server; `npm run preview` starts one on your own computer.

The web version works offline after the first visit. Nothing is sent anywhere: no accounts, analytics, web fonts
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

Code: Apache-2.0 ([LICENSE](../LICENSE)). Library data: CC BY 4.0 ([LICENSE-DATA.md](../LICENSE-DATA.md)).
