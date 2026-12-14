# UltraSim NDT

Free scan planner and simulator for ultrasonic testing of welds: UT, PAUT, TOFD and TFM. It runs in the browser, also without internet. Your projects stay on your device.

**For planning and training only. It does not replace a qualified procedure, a calibration on real blocks or a performance demonstration. It never says accept or reject.**

![The window](docs/progress/phase-3-window-dark.png)

## State

Being rebuilt. Now working: the window, the project, and a plate with a single-V weld. No beams or echoes yet. Order of work: [docs/PLAN.md](docs/PLAN.md).

The old version, with working UT, TOFD, PAUT and TFM pages, is in [legacy/](legacy/README.md). Open `legacy/UltraSim-NDT.html` with a double-click.

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

`npm run check` runs every test. The browser tests need `npx playwright install chromium` once, or the variable `PW_CHANNEL=msedge` to use the installed Edge.

## More

[What it does](docs/SPEC.md), [how it is built](docs/ARCHITECTURE.md), [look](docs/DESIGN_SYSTEM.md), [decisions](docs/DECISIONS.md), [validation](docs/VALIDATION.md), [changes](CHANGELOG.md).

Code: [Apache-2.0](LICENSE). Library data: [see LICENSE-DATA.md](LICENSE-DATA.md).
