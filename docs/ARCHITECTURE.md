# Architecture

Version for approval, 2026-12-14. Reasons for the choices are in [DECISIONS.md](DECISIONS.md).

## Modules

```
apps/web            React screens, project store, translations, offline
  | uses
packages/render     draws 2D views and the 3D scene from plain data. No React state, no physics
packages/physics    ray, beam, signal, tfm, fdtd. No screen code
packages/core       units, geometry, materials, library, project schema
legacy/             the old version, kept for reference, not built
```

Arrows go down only. `core` knows nothing about the others. A lint rule stops wrong imports.

| Package | Folder | Job |
|---|---|---|
| core | `units` | SI inside, mm or inch at the edge, number reading for every language |
| | `geometry` | closed outlines of lines and arcs, each edge with a role: scan face, back wall, bevel, bore |
| | `components`, `welds` | parameters in, outline out |
| | `library` | zod schemas and records with source, date and empty values |
| | `project` | the project schema, version number, upgrade steps |
| physics | `ray` | refraction, mode change, least-time paths, reflection at any edge |
| | `laws` | delays per element for steering and focus |
| | `beam` | pressure field, -6 dB envelope, focal size |
| | `signal` | pulse, flaw response, noise, A-scan and all scans |
| | `tfm` | element data, images per path set, sensitivity map, grid check |
| | `fdtd` | full-wave 2D |
| | `compute` | one job interface, with a GPU and a CPU worker version |
| render | `section`, `heat`, `trace`, `scene3d` | drawing, the same scale and cursor for all |

## The project: one object

```ts
interface Project {
  format: 'ultrasim-project';
  version: 3;
  name: string;
  part: Part;               // kind + parameters
  weld: Weld | null;
  material: Material;       // a full copy of the record, like probe and wedge
  groups: Group[];          // 0 to 8; probe, wedge, technique, scan position
  plan: { bevelLimit: number };
}
```

Flaws and the scan along the weld join it in phase 6.

Everything else is worked out from this object. Results are never stored in the file. Undo keeps earlier copies of this object.

## Data flow

```
user changes a field
  -> store: new Project, checked by zod
  -> quick path, same frame: outline, rays, checks                  (main thread, under 8 ms)
  -> slow path: job { kind, input, id } to a worker or the GPU      (coverage, beam, scans, TFM, full wave)
  -> result with the same id; an older id is thrown away
  -> render package draws
```

- While the user drags, slow jobs run on a coarse grid. A fine one follows 150 ms after the last change.
- A picture that is out of date is marked, never shown as current.
- A new job cancels the old one.

## Physics: four levels

| Level | Method | Where it runs | Label on screen |
|---|---|---|---|
| 1 Ray | least time through every interface, plane-wave energy at interfaces | main thread | Ray model |
| 2 Beam | each element cut into strips; ray tubes from each strip through the wedge and the walls, with directivity and loss; across the drawing an exact Fresnel sum | worker | Beam field model |
| 3 Signal | pulse x beam x flaw response (Kirchhoff for faces, GTD for tips) | workers; TFM sum on the GPU | Signal model |
| 4 Full wave | 2D elastic waves on a staggered grid, 4th order inside and 2nd order at surfaces, absorbing edges | GPU, or workers with a smaller area | Full-wave 2D |

**One flaw response for UT, PAUT, TOFD and TFM.** The old version had several, and TOFD tip echoes came out far too strong in thin plates (AUDIT.md). Now each method calls the same function, so levels agree.

## Compute targets

Measured on the old version or worked out by hand; to be measured again on a normal laptop in each phase.

| Job | Size | Old | Target |
|---|---|---|---|
| TFM image, 2 legs | 64 elements, 512 x 512 | 50 s | under 1 s GPU, under 8 s workers |
| TFM preview while dragging | 64 elements, 128 x 128 | - | under 100 ms GPU |
| Beams of 8 groups | 208 beams | - | 2 ms measured, main thread |
| Coverage, 8 groups | 0.25 mm grid | - | 60 ms measured, in a worker |
| Beam field | one beam, 56 x 49 points | - | under 1 s, in a worker |
| Signals of a group, first time | 26 beams, 20 mm plate | - | 3 s measured, in a worker, with progress. 600 mm shaft: 11 s |
| Signals after a changed flaw, gate or gain | same | - | about 1 s measured |
| Full wave, preview | 40 x 60 mm steel at 5 MHz, 10 points per shear wavelength: about 570,000 cells, 5,500 steps for 30 us | - | 30 pictures per second on the GPU |
| Full wave, exact | 100 x 50 mm, 15 points: 2.7 million cells, 12,000 steps | - | 80 to 90 s on a laptop GPU (estimate, not measured), with progress and stop |

Same input, GPU and CPU: a test compares both. Allowed difference 0.1 %, because GPU numbers have 32 bits.

## Files and safety

- Project files, links, CSV and DXF come from outside. All go through zod or a strict reader with size limits, and fail with a clear message.
- Text from files is shown as text, never as HTML. DXF text is ignored.
- The page may contact only its own address (content security policy). Nothing is sent anywhere.
- Projects live in IndexedDB. The browser can delete it, so the app reminds the user to save a file.

## Tests

| Kind | Tool | Rule |
|---|---|---|
| Formulas | Vitest | golden numbers from [PHYSICS.md](research/PHYSICS.md); tolerances are never loosened |
| GPU against CPU | Playwright in a real browser | 0.1 % |
| Screens | Playwright | desktop, tablet, phone; dark and light; left-to-right and right-to-left |
| Access | axe in Playwright | no serious finding |
| Speed | Playwright | the targets above, reported in every phase |

## Libraries (checked on npm, 2026-12-14)

| Library | Version | Use |
|---|---|---|
| React, React DOM | 19.3.1 | screens |
| TypeScript | **6.0.3, not 7.0.2** | typescript-eslint 8.75 accepts only versions below 6.1 |
| Vite, @vitejs/plugin-react | 8.4.2, 6.3.1 | build |
| Zustand | 5.1.0 | store; undo is our own short code |
| Tailwind CSS, Radix, shadcn, cmdk | 4.3.5, 1.8.4, 4.24.1, 1.1.1 | controls, dialogs, command palette |
| dockview-react | 8.11.1 | dockable panels |
| three | 0.187.0 | 3D view, see decision 50 |
| zod | 4.6.7 | schemas |
| i18next, react-i18next | 27.2.12, 18.0.3 | languages |
| vite-plugin-pwa | 2.0.0 | offline |
| (own reader) | - | DXF: `packages/core/src/dxf.ts`, see decision 30 |
| Vitest, Playwright | 5.1.2, 1.66.0 | tests |
| ESLint, typescript-eslint, Prettier | 10.17.0, 8.75.0, 3.10.2 | code quality |
| Inter, JetBrains Mono (Fontsource) | 5.3.2, 5.3.1 | fonts, shipped with the app |

All are MIT, Apache-2.0 or OFL. Versions are checked again on the day of install.
