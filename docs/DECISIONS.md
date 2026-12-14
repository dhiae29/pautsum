# Decisions for the rebuild

Sensible defaults chosen without asking. Earlier decisions for the old version are in [../DECISIONS.md](../DECISIONS.md). Say so if you want one changed.

| # | Decision | Reason | Other option |
|---|---|---|---|
| 1 | TypeScript 6.0.3, not 7 | The lint tool for TypeScript (8.75.0) accepts only versions below 6.1 | TypeScript 7 without type-aware lint. Change when the lint tool supports it |
| 2 | React replaces Preact | Your brief; Radix, shadcn and the 3D library are made for React | Preact is smaller, but needs a compatibility layer |
| 3 | dockview for the panels | Dockable panels with saved layouts are hard to write well; MIT, works with React 19 | react-resizable-panels: no docking |
| 4 | Own undo, no zundo | The project is one object that is never changed in place. Keeping old copies is a few lines, and one drag must be one step | zundo 2.3.0, last release 2024 |
| 5 | Report through the browser's print window | Sharp drawings, real text, and Arabic works. pdf-lib had its last release in 2021 and does not join Arabic letters | pdf-lib. Price of our choice: the user clicks "Save as PDF" |
| 6 | GPU first, then workers in TypeScript. No WebGL2 or WASM compute at first | Two versions of each heavy job are enough to keep correct. The worker version also is the test for the GPU version | WASM, if workers miss the targets in ARCHITECTURE.md |
| 7 | 2D views on normal canvas, 3D on WebGL | A section has hundreds of lines, not millions. Heat maps are one picture | WebGPU drawing. Change if 60 fps is missed |
| 8 | Separate `packages/physics` and `packages/render` as in the brief | The brief's layout fits | - |
| 9 | Old app moves to `legacy/` in phase 3 with `git mv`; nothing is deleted | One clean project, and the old one stays readable. Tag `legacy-v1` keeps it too | Leave it in place: two apps in the same folders |
| 10 | Old formulas come over one by one, each with its test | The audit found them correct. "Do not patch" is respected: new structure, checked maths | Write all again and risk new mistakes |
| 11 | Fonts are shipped inside the app | The old rule "no web fonts" was about outside requests. There are none | System fonts |
| 12 | Licences stay: Apache-2.0 for code, CC BY 4.0 for data | Decided on 2026-12-10 | - |
| 13 | No instrument set-up files | The formats are under licence, and your brief forbids it | Focal-law CSV |
| 14 | TFM limit is typed by the user; the field starts at 2 dB and names its source | Only makers' papers give it in public; the code text is paid | No start value |
| 15 | FMC rules are cited as "ASME V 2023, Art. 4, App. XI" | Sources disagree where they are in the 2025 edition | Change after someone reads the 2025 book |
| 16 | Curved and annular arrays, 3D nozzle path, zonal aiming, POD and anisotropic welds come later | Each is a large model of its own; the release must not wait | - |
| 17 | Beam colours per leg: blue, orange, pink-violet, tested for three kinds of colour blindness (DESIGN_SYSTEM.md); gaps are hatched too | Colour is never the only sign | - |
| 18 | Steel starts at 5920 and 3240 m/s, as in your brief | The old version used 5900 and 3230. Both are normal values. The user can change them | Keep the old values |
| 19 | Beam field from many small sources carried along rays, not Gaussian beams | One model for single probes and arrays at any angle. Gaussian beams fail at steep angles | Gaussian beams, faster for one round probe |
| 20 | Formulas from papers are written by us. If a piece of arim (MIT) is ever copied, its notice comes with it | Clear rights | - |
| 21 | Hosting is decided in phase 9 | The build is plain files and runs on any of the three hosts | - |
