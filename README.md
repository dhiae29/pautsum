# UltraSim NDT

Free scan planner and simulator for ultrasonic testing of welds: UT, PAUT, TOFD and TFM. It runs in the browser, also without internet. Your projects stay on your device.

**For planning and training only. It does not replace a qualified procedure, a calibration on real blocks or a performance demonstration. It never says accept or reject.**

![The window](docs/progress/phase-6-signals-light.png)

## State

The planned work is built, except cladding and high temperature. Working now:

- **Planning:** components and welds, drawings from DXF, cuts through 3D parts from STL, the probe and wedge library, calibration blocks, beams, coverage, warnings, a wizard and reports for print and Word.
- **Signals:** flaws, A-scans and scan pictures for UT, PAUT and TOFD, corrosion with a wall map, zonal scan with a strip chart, TFM with path sets and sensitivity maps.
- **Physics views:** the beam field in 3D and the full wave in 2D.
- **Training:** lessons, exercises, an exam with a hidden flaw, and POD from your own trials.
- **Languages:** English. French and Arabic are drafts that no inspector has read yet.
- **Desktop:** a Windows installer, not signed: [desktop/README.md](desktop/README.md).

Echo heights are checked against formulas and against one set of published measurements on steel, not yet against the owner's instrument. What agrees and what does not: [docs/VALIDATION.md](docs/VALIDATION.md). Order of work: [docs/PLAN.md](docs/PLAN.md).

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
