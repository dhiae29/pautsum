# Competitors: what they do, and what we take from it

Date: 2026-12-14. Sources with links for every fact are in [beamtool-evident.md](notes/beamtool-evident.md) and [eddyfi-civa-open.md](notes/eddyfi-civa-open.md). Nothing here was tested in the real programs; it comes from public pages, makers' PDFs and directory listings.

**Words used.** "Yes" = a public source says so. "?" = I found no public statement. It does not mean the tool cannot do it. "No" = a source says it cannot.

## 1. In five lines

1. No free scan-plan designer that runs in a browser turned up in this search. The field is open.
2. No tool except Capture had any price on public pages, and that one price could not be confirmed.
3. All makers follow the same order: part, weld, probe and wedge, groups, scan, report. We use the same order.
4. The strongest new ideas are sensitivity maps per TFM path, side-by-side comparison of techniques, and a list of warnings.
5. No maker publishes the equations behind its maps. We publish ours, with the tests.

## 2. Feature matrix

Priority: **MVP** = in the first release. **Later** = planned after it.

| Feature | BeamTool 10/11 | Evident ScanPlan / SetupBuilder | Evident AIM | Eddyfi Capture / Cypher | CIVA UT | Sonatest UTstudio+ / WAVE | UltraVision | Our priority |
|---|---|---|---|---|---|---|---|---|
| Step-by-step wizard | Yes (guide order) | Yes | ? | ? | ? | ? | ? | **MVP** |
| Plate and pipe welds | Yes | Yes | Yes | Yes | Yes | Yes | ? | **MVP** |
| Nozzle | ? | ? | ? | Yes, limited view | Yes | ? | ? | **MVP** (section view), 3D path later |
| Custom profile, CAD import | Yes | ? | ? | Yes | Yes | Yes (WAVE) | ? | **MVP** (DXF 2D) |
| Sector, linear and compound scans | Yes (compound ?) | Yes | ? | Yes | Yes | Yes | ? | **MVP** |
| Pitch-catch, tandem | Yes | ? | ? | ? | Yes | ? | ? | **MVP** |
| TOFD pair, PCS, dead zones | Yes | Yes (SetupBuilder) | ? | Yes | Yes | Yes | Yes | **MVP** |
| Many skips with bevel angle check | Yes | ? | ? | Yes (Cypher) | Yes | ? | ? | **MVP** |
| Coverage shown on the weld | Yes | Yes | ? | Yes | Yes | ? | Yes | **MVP**, with a % figure |
| Zones on the bevel (zonal) | Add-on | ? | ? | ? | Yes (AUT) | ? | ? | Later |
| Beam field, focal size | Yes (v11) | Near field only | ? | ? | Yes | ? | Yes | **MVP** |
| Echoes from flaws (A, S, B, C) | 2D paths only | ? | No | ? | Yes | ? | ? | **MVP** |
| TFM path sets | Yes (v11) | Yes | Yes | Yes | Yes | Yes | ? | **MVP** |
| Sensitivity map per path and flaw angle | ? | Uses AIM | Yes | ? | Yes | ? | ? | **MVP** |
| Point spread, focal quality map | Yes (v11) | ? | ? | ? | ? | ? | ? | **MVP** |
| Compare two techniques side by side | Yes (v11) | ? | By one index number | ? | Parametric studies | ? | ? | **MVP** (two set-ups) |
| Warnings list | Yes (v11) | ? | ? | ? | ? | ? | Status symbols | **MVP** |
| Full-wave model | ? | ? | ? | ? | Option | ? | ? | **MVP** (2D, training) |
| Probability of detection | ? | ? | ? | ? | Yes | ? | ? | Later |
| Report with drawings | Yes | Yes | ? | Yes | Yes | Yes | ? | **MVP** |
| Send the set-up to an instrument | Through WeldSight | Yes | ? | Yes | ? | Yes | ? | Not planned: formats under licence. Focal-law CSV instead |
| Works offline in a browser, no login, free | No (licence) | No (licence) | ? | No (licence) | No (licence) | ? | No (licence) | **MVP** |
| Formulas and tests open to everyone | No | No | Paper, no equations | No | No | No | No | **MVP** |

## 3. Ways of working we adopt

| # | Pattern | Where seen | How we do it |
|---|---|---|---|
| 1 | Fixed order of steps | ScanPlan | Eight steps on the left. Experts can jump anywhere |
| 2 | Warnings tab | BeamTool 11 | "Checks" list: what is wrong, then what to do |
| 3 | Readout under the cursor: path, time, angle | BeamTool 11 | One readout, same point marked in every view |
| 4 | Sensitivity colours in 3 dB steps, plus one number that compares path sets | AIM | Same idea from our own model, equations shown |
| 5 | Flaw type and angle as two controls that redraw the map | AIM | Two fields above the map |
| 6 | First choose the paths that cover the zone, then the strongest one | AIM notes | Written into the TFM step as guidance |
| 7 | Compare techniques with numbers | BeamTool 11 | Set-up A and B, same part, one table |
| 8 | Names of axes used by the industry: scan, index, depth, sound path | Capture 5, BeamTool 11 | Same names everywhere, also in exports |
| 9 | TOFD drawing with PCS and dead zones that moves when you drag | UltraVision Touch | Drag the crossover point, PCS follows |
| 10 | High-contrast screen for work outside | Capture 5 | High contrast in both themes, large controls on tablets |
| 11 | Merge of groups: highest or average value | Capture 5 | Combined view of all groups |
| 12 | Plan on the computer, then carry it to the site | ScanPlan, WAVE Companion | Works offline; project file, link and PDF |

## 4. What we do differently

- Every number has a "how is this calculated" panel with the formula and its source.
- Every picture says which model made it.
- The sourced library shows what is missing. It never fills a gap with a guess.

## 5. Not verified

- Screen layouts of BeamTool and Capture. Your screenshots in `docs/reference-screens/` would help most here.
- Opinions of inspectors. No independent review was found for any tool.
- Prices.
