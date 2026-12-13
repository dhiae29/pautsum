# Research notes: Eddyfi, CIVA, Sonatest, Zetec, Waygate, open-source UT tools

Date: 2026-12-14. Read-only web research. Facts are paraphrased; each has a URL.
"not found" means I looked and did not find it on a page I could read. No software was downloaded.
Source type is marked: **maker** = maker's own page, **reseller/forum** = third party.

Limits of this research:
- Several PDFs (Capture 5.0 notes, CIVA 2025 description) were read as text from the maker's PDF. Web pages were read through a summarising fetch tool, so small details may be lost.
- No user reviews or complaints from inspectors were found for any tool (searched Capture only). Praise/complaint sections say so.
- "LIPS" was not found as an ultrasonic tool. "SimSonic" was not found by search.

---

## 1. Eddyfi Capture (Gekko / Mantis / PC)

Maker pages: https://eddyfi.com/en/software/capture-gekko-mantis , https://eddyfi.com/doc/Software/Capture_v5.0_New_features.pdf , https://eddyfi.com/doc/SoftwareDownloads/Capture_v5.0_release_note-01-01.pdf

Basics (maker):
- Capture is the embedded UT software of Gekko and Mantis and is also a PC program (https://eddyfi.com/en/software/capture-gekko-mantis).
- v5.0 released 2024-12-04. Cloud-based licensing. Panther not supported by 5.0. Sinus arm scanner dropped (release note above).
- A v5.1 exists; its release note lists a known FMC recording issue in Capture 5 (https://www.eddyfi.com/doc/SoftwareDownloads/Capture_v5.1_release_note-01.pdf, seen only via search summary).
- PC requirements: Windows 10/11 64-bit, min 8 GB RAM, 1024x768; GPU not used for processing (release note above).

### Feature table

| Feature | Tool | Yes/No/not found | Source |
|---|---|---|---|
| Embedded scan plan tools (CAD import, focal laws, complex geometry) | Capture (Mantis page) | Yes (stated) | https://www.eddyfi.com/en/product/capture (Mantis/Capture product page, maker) |
| Scan plan with multi-skip ray tracing up to ~20 rebounds, bevel perpendicularity check | Cypher PC (not Capture) | Yes, in Cypher | https://blog.eddyfi.com/en/how-to-set-the-perfect-scan-plan-for-weld-inspection-using-tofd-paut-and-tfm |
| Same multi-skip/bevel scan plan inside Capture | Capture | not found | (Capture pages do not mention ray tracing) |
| Calibration wizards (velocity, wedge delay, angle, amplitude balance, TCG) | Capture | Yes | https://www.eddyfi.com/en/product/capture |
| "3-click" calibration claim | Capture | Yes (marketing) | search summary of Eddyfi pages; not confirmed on a page I could open |
| TFM + TOFD in one setup (up to 4 TFM groups + 4 TOFD groups) | Capture 5.0 | Yes | https://eddyfi.com/doc/Software/Capture_v5.0_New_features.pdf |
| TOFD PCS adjust in TOFD settings; TOFD views | Capture 5.0 | Yes | same PDF |
| View fusion (merge groups offline; Max, Mean, Multi modes) | Capture 5.0 | Yes | same PDF |
| Specimen views top/side, live, for PAUT weld and TFM | Capture 5.0 | Yes; limited for complex shapes (nozzle, 2D CAD) | release note above |
| Auto-sizing / assisted analysis, indication table | Capture | Yes | https://www.eddyfi.com/en/product/capture |
| CAD overlays imported | Capture | Yes | same |
| Ref button sets gate amplitude to reference gain; Ctrl+click reference cursor, Shift+click measure cursor | Capture 5.0 | Yes | release note above |
| Scales follow industry names (scan, index, depth, sound path, TOF, amplitude) | Capture 5.0 | Yes | New_features PDF |
| High-contrast UI for outdoor use | Capture 5.0 | Yes (stated aim: more contrast for external use) | New_features PDF |
| Wi-Fi and OneDrive file transfer (upload, not sync) | Capture 5.0 | Yes | New_features PDF |
| Single-file data (*.capture_acq) and setup (*.capture_app) | Capture 5.0 | Yes | New_features PDF |
| Bevel angle input / bevel-aware scan plan inside Capture | Capture | not found | - |
| Multi-skip rays inside Capture | Capture | not found | - |
| Public price | Capture | Not on maker pages. A search snippet of the Eddyfi store listed "PRO" perpetual at USD 11,095; page itself could not be re-read. Treat as unverified | https://store.eddyfi.com/capturetm-pro-software.html (redirects to a page with no price) |

### Workflow (in order, from Capture 5.0 material)
1. Build setup: probes panel (load from database or create), groups (PAUT, TFM, TOFD), add TOFD views in Display panel. (New_features PDF)
2. Calibrate with wizards (velocity, wedge delay, TCG, etc.). (Product page)
3. Scan. Live views; Ref button sets scan gain. (release note)
4. Analyse: gain, cursors, view fusion, specimen views, sizing, indication table. (PDFs above)
5. Report and transfer (USB, Wi-Fi, OneDrive; PC for offline setup and reports). (Product page)

### Screen organisation
- Panels named: Probes, Display, layout management, System information (top-left toolbar). (New_features PDF)
- Layout of the main screen beyond this: not found.

### Praise / complaints
- Independent user praise or complaints: not found. Only maker marketing and a distributor sheet (https://www.silverwingndt.com/doc/ProductsDownloadables/Capture-Specification-sheet.pdf, reseller).

### Limits
- Panther unsupported in 5.0; specimen view limited for complex shapes; Windows user-session access limited (release note).
- Closed, licensed, tied to Eddyfi hardware ecosystem.

### Eddyfi UltraVision Touch (PC, Topaz) - related
- Guided virtual probe placement for volumetric coverage; one image with several views. TOFD calculator gives PCS, front wedge spacing, dead zones with adjustable ray image. Calibration layouts with status symbols; scan only starts when all are green. Free PC viewer; full analysis needs licence. Price not listed. https://eddyfi.com/en/product/ultravision-touch (maker)

---

## 2. CIVA UT (Extende / CEA)

Maker pages: https://www.extende.com/wp-content/uploads/CIVA_2025_Description_EN.pdf , https://www.extende.com/civa-ndt-simulation-software/civa-education/ , https://www.extende.com/universities

### Feature table

| Feature | Tool | Yes/No/not found | Source |
|---|---|---|---|
| Beam computation (flaw-free beam propagation) | CIVA UT | Yes | CIVA_2025_Description_EN.pdf |
| Inspection simulation (echoes from defects/boundaries) | CIVA UT | Yes | same |
| "Sensitivity coverage" maps for a scan plan | CIVA UT | Yes | same |
| Ray tracer: multiple skips, mode conversion L/S, shows covered area | CIVA UT | Yes | same |
| Outputs A-scan, echodynamic, B/C/S/E-scan, 3D view on part | CIVA UT | Yes | same |
| Semi-analytical and finite-element methods, cross-validation | CIVA UT | Yes | same |
| FE module (CIVA ATHENA2D, coupling to EDF code) | CIVA option | Yes, optional | same |
| FIDEL2D finite difference (Airbus) | CIVA option | Yes, optional | same |
| POD curves, metamodels, parametric studies, Sobol ranking (AUT Pipeline) | CIVA UT / AUT Pipeline | Yes | same |
| Delay law calculator, FMC-TFM, PWI-TFM, sectorial, matrix probes | CIVA UT | Yes | same |
| 3D CAD import, 2D CAD editor, weld and nozzle templates | CIVA UT | Yes | same |
| TOFD and tandem | CIVA UT | Yes | same |
| Scripting (Python / Matlab) | CIVA Script, optional | Yes | same |
| Reads Eddyfi, MFMC, Olympus, Sonatest, Zetec-text data | CIVA UT Analysis | Yes | same |
| Languages (UT): EN, FR, DE, ES, RU, ZH | CIVA | Yes | same |
| Education version | CIVA Education v2 | Yes: "streamlined version" for teaching; limits, price, licence not found | https://www.extende.com/civa-ndt-simulation-software/civa-education/ |
| Free version | CIVA | Not found. University offers: discounts and network licences, plus free teaching tools (e.g. WIDGENDT for phased array, slowness curves, Snell) | https://www.extende.com/universities |
| Public price | CIVA | not found | - |

### Workflow (in order)
1. Define component (parametric shape, 2D/3D CAD, layers).
2. Define probe and wedge, delay laws.
3. Define flaws.
4. Choose scan pattern.
5. Run beam computation, sensitivity coverage, or inspection simulation.
6. View in 2D and 3D; analyse with ROI, -x dB contour, segmentation, indication table; report PDF/HTML/CSV.
(Basis: CIVA_2025_Description_EN.pdf; step order is my summary of its module list, not an official numbered workflow.)

### Screen organisation
- Not found in text. The PDF names a 3D view, an analysis toolbar, layout definition and back-up, customizable analysis banner.

### Praise / complaints
- Not found from users. A US NRC-hosted report compares CIVA and UltraVision beam models for austenitic welds (https://www.nrc.gov/docs/ML1901/ML19010A072.pdf, via search summary, not read in full).

### Limits
- Commercial, paid, licence-managed. Beyond what the PDF says: not found.

### Also seen
- CIVA AUT Pipeline: dedicated girth weld channels (Fill, Hot Pass, Cap, Root, Volume), calibration strip chart, sizing accuracy, POD heat maps. Same PDF.

---

## 3. Sonatest, Zetec, Waygate / Baker Hughes (and Evident for comparison)

### 3a. Sonatest

| Feature | Tool | Yes/No/not found | Source |
|---|---|---|---|
| PC setup builder for PA, TOFD, FMC, TFM, conventional UT, multiscan | UTstudio+ | Yes | https://sonatest.com/products/software/utstudio |
| Material and weld profiles, scan plans, single/dual axis encoded | UTstudio+ | Yes | same |
| Auto sizing (6 dB drop, thickness range) | UTstudio+ | Yes | same |
| FMC/TFM region-of-interest extraction in any propagation mode | UTstudio+ | Yes | same |
| C-scan review (corrosion, composites) | UTstudio+ | Yes | same |
| PDF report with calibration data, CSV export | UTstudio+ | Yes | same |
| Instruments supported: VEO3, VEO+, Prisma (legacy) | UTstudio+ | Yes | same |
| Interactive scan plan with real-time ray tracing, CAD part import | WAVE flaw detector | Yes | https://sonatest.com/products/flaw-detectors/wave |
| Setup builder on PC: "WAVE Companion", up to 50 apps, USB-C/ethernet/wireless | WAVE | Yes | same |
| "WaveStudio" as a product name | - | not found (only WAVE Companion and UTstudio+) | - |
| Price | both | not found; quote only | pages above |

Workflow (UTstudio+): build config on PC, export by USB/email, technician loads and calibrates, review and size, report. (https://sonatest.com/products/software/utstudio)
Praise/complaints: not found. Limits: UTstudio+ list shows no WAVE support (listed instruments only).

### 3b. Zetec UltraVision (now Eddyfi)
- Scan plan with ray tracing and beam simulation described by a Zetec product manager (via search summary of zetec.com pages; page not opened). Search results: https://zetec.com/?p=2753 , https://www.zetec.com/wp-content/uploads/2016/12/UltraVision-3-8R13_ProductBulletin.pdf
- Scanner creation tool, overlays, focal law calculator, volumetric C-scan merging, 2D specimen overlays, files up to 20 GB (search summary of product bulletins, 2016-2017). Possibly outdated.
- UltraVision Touch: see Eddyfi section above (maker).
- Price: not found. Praise/complaints: not found.

### 3c. Waygate / Baker Hughes
- Mentor UT: guided workflows, user-defined menus, views A, C, E, S-scan; EN ISO 18563-1 / 12668-1 stated. https://www.bakerhughes.com/waygate-technologies/news-insights (maker, via search summary) and reseller page https://www.ndtproducts.ca/product/mentor-ut-phased-array-flaw-detector/ (reseller).
- Mentor Create (build custom menus) and offline analysis software: reseller page above.
- Scan plan feature: not found. Price: not found (quote only on reseller).
- Praise/complaints: not found.

### 3d. Evident (Olympus), for comparison (not requested but directly relevant)
- ScanPlan: step-by-step builder (part, probe/wedge, group, scan pattern, save), 3D model of scan plan, makes setup files for OmniScan X4 etc. Price not stated. https://ims.evidentscientific.com/products/software/scanplan (maker)
- NDT SetupBuilder: PC tool for PAUT, TOFD, conventional setups. https://ims.evidentscientific.com/en/products/software/ndt-setupbuilder (maker, via search; not opened)
- Free TomoVIEWER and OmniPC viewers exist (search summary; old OS support listed).

---

## 4. Free and open-source tools

| Tool | Licence | Language | Last release / commit | What it does | Use for us | Source |
|---|---|---|---|---|---|---|
| arim (Bristol NDT) | MIT (GitHub page); docs page shows copyright only | Python 3 | Docs v0.10, 2025-06-11. Last commit date: not found | 2D ray-based forward model, contact and immersion; TFM and multi-view TFM | Validate TFM paths/times, multi-view logic. Learn model structure. Do not copy code without checking MIT terms and keep notices | https://github.com/ndtatbristol/arim ; https://mgchandler.github.io/arim-mgc |
| BRAIN v1 (Bristol) | not found (repo shows none) | MATLAB, some C++/CUDA/C | not found | FMC acquisition and processing platform; needs MATLAB toolboxes | Low value for us. Ask before any reuse as licence unknown | https://github.com/ultrasunix/brain1 (fork of ndtatbristol/brain1); https://sourceforge.net/projects/bristol-brain/ |
| MFMC format (Bristol) | not found | spec + MATLAB example | not found | Common file format for FMC data | Possible import format later | https://www.bristol.ac.uk/research/groups/ndt/projects/multi-frame-matrix/ |
| Pogo (Imperial) | Commercial licence; not open source | GPU FE solver | not found | Elastodynamic FE for NDT, very fast on GPU | Cannot use; reference only | https://www.imperial.ac.uk/non-destructive-evaluation/publications-products-and-services/pogo/ |
| k-Wave (MATLAB) | LGPL | MATLAB (+C++/CUDA binaries) | v1.4.1, 2025-12-17 | Acoustic wave simulation (mostly medical, fluid-like) | Weak fit for steel shear waves. Maybe only for coarse field checks | https://www.k-wave.org/license.php (search result summary; page itself timed out) |
| k-wave-python | LGPL-3.0 from v0.4.0 | Python | latest 0.6.2 per PyPI stats (unverified) | Python port of k-Wave | Same as above | https://www.github.com/waltsims/k-wave-python (from search results) |
| MUST / SIMUS (Garcia) | SIMUS: LGPL. MUST overall: not confirmed | MATLAB | not found | Medical ultrasound simulator and toolbox | Not NDT of metals. Low value | https://www.mathworks.com/matlabcentral/fileexchange/78161-must-matlab-ultrasound-toolbox |
| SimNDT | not stated on page | Python + OpenCL | not found (15 commits) | 2D elastic EFIT, pulse-echo, tomography, GUI | Possible cross-check of wave physics in simple cases; stale | https://github.com/mmolero/SimNDT |
| PanNDE (NASA) | listed as open source (details not read) | not found | not found | Computational NDE code | Not checked in depth | https://software.nasa.gov/software/LAR-19800-1 |
| SimSonic | not found | - | - | Not found by search | Unknown | - |
| LIPS | not found | - | - | Not found as a UT tool | Unknown | - |
| CIVA Education | commercial; price not found | - | v2 | Simplified CIVA for teaching | Good reference for what a teaching UX looks like | https://www.extende.com/civa-ndt-simulation-software/civa-education/ |
| Extende WIDGENDT | free per Extende; type not stated | not found | not found | Interactive teaching widgets: phased array, slowness curves, Snell | Closest free interactive teaching tool seen. Compare our PAUT page | https://www.extende.com/universities |
| Web-based UT simulators / scan-plan calculators | - | - | - | Not found (none found in search) | Gap in the market | search: free online phased array scan plan calculator |
| Phone apps | - | - | - | Not found | Gap | not searched in depth |

Note: arim and k-Wave are research code. Neither is a scan-plan designer. Nothing found is a free browser-based scan-plan tool.

---

## 5. UX patterns worth adopting

| Pattern | Why | Where seen |
|---|---|---|
| Step-by-step builder: part, probe/wedge, group, scan pattern, save | Fits a beginner; one decision per screen; matches how people plan | Evident ScanPlan (https://ims.evidentscientific.com/products/software/scanplan) |
| Scan plan checklist: geometry, coverage, probes, beams, bevel incidence, TOFD PCS/depth, multi-skip, TFM paths, two-sided access, validation | Gives structure and a "done" test per step | Eddyfi blog (https://blog.eddyfi.com/en/how-to-set-the-perfect-scan-plan-for-weld-inspection-using-tofd-paut-and-tfm) |
| Virtual probe placement on a specimen with several views in one image | Shows coverage at a glance | UltraVision Touch (https://eddyfi.com/en/product/ultravision-touch) |
| TOFD calculator with draggable ray picture: PCS, dead zones | Link numbers to a picture | UltraVision Touch |
| Real-time ray tracer beside the scan plan to separate true flaws from geometry echoes | Teaches geometric indications | Sonatest WAVE (https://sonatest.com/products/flaw-detectors/wave) |
| Ray tracing with mode conversion and multiple skips, covered area shown | Core of coverage logic | CIVA (CIVA_2025_Description_EN.pdf) |
| Sensitivity-coverage map for a scan plan | Shows where detection is weak, not only where beams pass | CIVA |
| Calibration status symbols; scan locked until all green | Prevents skipped steps | UltraVision Touch |
| Calibration wizards in short fixed order | Fewer errors | Capture (https://www.eddyfi.com/en/product/capture) |
| One-click "Ref" gain and modifier-click cursors (Ctrl = reference, Shift = measure) | Fast measuring; shortcut idea for desktop | Capture 5.0 (release note) |
| View fusion with Max / Mean / product modes | Simple choice for merged images | Capture 5.0 |
| Industry-standard axis names and consistent axis colours | Less confusion between views | Capture 5.0 |
| High-contrast theme for outdoor/field use | Real use in sun | Capture 5.0 |
| Indication table with chosen columns, one-click CSV/PDF | Report path is short | CIVA UT Analysis; UTstudio+ |
| Save custom analysis layouts and reuse | Consistency, fewer errors | CIVA UT Analysis |
| Setup built on PC, loaded on instrument by USB | Our app as the "PC side" planner; export a file | UTstudio+, ScanPlan, WAVE Companion |
| Teaching widgets for Snell, slowness curves | Our training aim | Extende WIDGENDT |
| Parametric / sensitivity study with ranked variables (Sobol) | "What matters most" view for training | CIVA AUT Pipeline |

## 6. Gaps and risks for our product (from this research)
- No free browser-based UT scan-plan designer was found. Open space.
- Capture itself has no confirmed multi-skip or bevel tool; Eddyfi shows these in Cypher. Check Cypher pages before comparing.
- Prices are not public for nearly all tools.
- Keep our own formulas. Do not copy code or text from any tool above. arim (MIT) could be used as a numeric cross-check only; confirm licence in its LICENSE file first.
