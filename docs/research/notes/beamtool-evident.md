# Research notes: BeamTool, Evident scan-plan tools, AIM

Date: 2026-12-14. Read-only web research. Planning/training aid context only.
Rules used: every fact has a URL. "not found" = I did not see it in any source. No manual text copied.
Source types: **[maker]** = Evident or Eclipse own page. **[listing]** = third-party directory page (copy of vendor text). **[Scribd/SlideShare/Manualzilla]** = uploaded manuals, unofficial host.
Not fetched at all: eclipsescientific.com (the one URL I tried returned 404; Environmental Expert returned 403 to fetch; its text reached me only via search summaries).

---

## 1. Eclipse Scientific BeamTool

### What it is
- UT technique-development software: model, validate and document PAUT, TOFD and conventional UT scan plans. Vendor: Eclipse Scientific, Waterloo, Ontario. (search summary of [listing] https://www.environmental-expert.com/software/ut-technique-development-software-for-ultrasonic-inspections-1097027 ; vendor name/place from [Manualzilla, v6 manual] https://manualzilla.com/doc/5764792/beamtool-user-manual---eclipse-scientific-products-inc?page=32)
- Newest version I found: **BeamTool 11**. No release date found. No version 12 found. (listing above)

### Versions and what changed
| Version | What I found | Source |
|---|---|---|
| 6 | Manual ~309 pages; chapters: workspace, piece setup (plate, axial, circumferential, custom), weld setup, calibration blocks, probes. Copyright 2014. | https://manualzilla.com/doc/5764792/beamtool-user-manual---eclipse-scientific-products-inc?page=32 |
| 9 | Phoenix ISL TOFD probes and wedges added (2020). | https://www.onestopndt.com/blogs/eclipse-scientific-add-phoenix-isl-tofd-probe (title/summary only, via search) |
| 10 | User manual exists (228 pages on Scribd). New-feature list: not found. | https://www.scribd.com/document/633466930/BeamTool-10-User-Manual-pdf |
| 11 | Technique comparison (ranks candidate techniques quantitatively for FMC, Linear, Sectorial, Spread beamsets; PSF + focal metrics side by side). Warnings tab (flags technique pitfalls, e.g. badly drawn custom geometry; also a toolbar dropdown for all probes/beamsets). "Workspace Information" (shows travel path, time of flight, beam angle for beam nearest the cursor). Choice of Cartesian or Index/Depth/Scan axes. PSF/focal-metric simulation now works in custom pieces. More PAUT support across existing features. | https://www.environmental-expert.com/software/ut-technique-development-software-for-ultrasonic-inspections-1097027 (via search summaries only, [listing]) |

### Workflow (in order, per BeamTool 10 guide)
1. Select piece type. 2. Configure piece and weld. 3. Add and configure probes. 4. Add and configure beams. 5. Add geometries (flaws/features). 6. Create reports.
Source: https://www.scribd.com/document/633466930/BeamTool-10-User-Manual-pdf (Getting Started section only; rest not visible).

### Screen layout
Not found in detail. Seen: one workspace holding PA, conventional and TOFD probes together; toolbar with Warnings dropdown (v11); CAD-style drawing tools with layers, snapping, coordinate readout, command prompt; tooltips on buttons/menus.
Sources: https://www.slideshare.net/ImaginosNDE/esbeamtoola4 ; https://www.scribd.com/document/633466930/BeamTool-10-User-Manual-pdf ; listing above.

### Feature table
| Feature | Tool | yes/no/not found | Source |
|---|---|---|---|
| PAUT, TOFD, conventional probes in one workspace | BeamTool | yes | https://www.slideshare.net/ImaginosNDE/esbeamtoola4 |
| Plate, ID/OD pipe/boiler pieces | BeamTool | yes | same |
| Custom shapes drawn with CAD-style tools, bitmap backdrop import | BeamTool | yes | same |
| Probes pinned to ID/OD surface follow curvature | BeamTool | yes | same |
| Linear and sectorial beamsets, focal-law beam solver | BeamTool | yes | same |
| Focus types True Depth, Projection, Half Path | BeamTool | yes | same |
| Beam spread at chosen dB drop, near-field check | BeamTool | yes | same |
| Pitch-catch incl. bevel reflection | BeamTool | yes | same |
| TOFD: cross-over, dead zones, position from PCS | BeamTool | yes | same |
| Ray-tracing coverage, draw flaws and see 2D reflections | BeamTool | yes | same |
| PSF / focal-metric simulation (sensitivity, lateral/axial resolution) | BeamTool 11 | yes | listing (above) |
| FMC beamset | BeamTool 11 | yes (named in comparison feature) | listing |
| Quantitative technique comparison | BeamTool 11 | yes | listing |
| Warnings tab | BeamTool 11 | yes | listing |
| HTML reports, editable templates with workspace fields | BeamTool | yes | https://www.slideshare.net/ImaginosNDE/esbeamtoola4 |
| ZONAL add-on (weld zones, auto-target beams to bevel zones) | BeamTool | yes (add-on) | same |
| A-Scan and HighTemp add-ons | BeamTool | names only, content not found | same |
| Fabrication-code parameters | BeamTool (inside WeldSight) | yes, per Evident page | https://ims.evidentscientific.com/products/software/weldsight |
| TFM / AIM-like sensitivity model | BeamTool | not found (PSF/focal metric is a different tool) | - |
| Dedicated data export formats (e.g. setup files) | BeamTool | not found (slideshare says report content can be copied) | slideshare above |
| Used inside WeldSight as scan plan designer | BeamTool | yes | https://ims.evidentscientific.com/products/software/weldsight |
| Price | BeamTool | not found | - |
| Licence | BeamTool | HASP USB key ("HardLock") or software licence ("SoftLock"); HardLock suits multi-machine use. For v10. | https://www.scribd.com/document/603831603/BEAMTOOL-10-SOFTLOCK (via search summary) |

### User opinions
Not found. Searches returned no forum or review posts about BeamTool. (Search for reviews; results were all about the unrelated Eclipse IDE.) Do not infer likes or complaints.

---

## 2. Evident scan-plan tools

### 2a. OmniScan X4 on-board scan plan + ScanPlan (PC)
Source: https://ims.evidentscientific.com/en/insights/make-the-most-of-your-omniscan [maker] ; https://ims.evidentscientific.com/products/software/scanplan [maker] ; https://ims.evidentscientific.com/products/phased-array/omniscan-x4 [maker]

**Workflow (four tabs, same on unit and PC):**
1. PART & WELD: geometry, dimensions, thickness, material.
2. PROBES & WEDGES: set parameters or pick an application preset.
3. GROUPS: choose/rename groups: Linear, Sectorial, Compound, PAUT/0° with overlap, TFM/PCI, PWI.
4. SCANNING: scan pattern, scan and index axes.
Then save the file. ScanPlan: "from scratch or edit existing".

**Other facts**
- Integrated 3D view and AIM modelling to check a plan before fieldwork; screenshots go to reports. (insights page)
- Axes can be named, datum point set relative to the asset, orientation correction for report schematics. (X4 page)
- Perpetual licence, no dongle, free quarterly updates (insights page). Price: not found.
- File format `.uset`; move by USB or OneDrive to OmniScan X4, QuickScan iX PA/PA+, or AeroView. (ScanPlan page)
- PC OS/hardware requirements: not found.
- X4 page: weld/part uses listed (pressure vessels, pipes, boiler tubes, pipelines, wind towers, structural steel, clad). Up to 4 TFM/PCI groups at once; TFM image up to 1024x1024; plane-wave imaging with linear probes.
- Whether AIM runs in the X4 on-board scan plan: the X4 page only mentions "AIM model" in the TFM scan plan, without explanation. The detailed AIM sources describe X3 and MXU/PC. Treat X4 on-board AIM as "mentioned, not explained".

### 2b. NDT SetupBuilder (older PC tool)
Source: https://ims.evidentscientific.com/en/products/software/ndt-setupbuilder [maker]
- 2D/3D ray-tracing views (top, side, end, 3D); Evident wedge/probe libraries plus user-defined; custom weld templates; beam formation and near-field info; element deactivation; focus by true depth or half-path; scan plan reports; metric and US units; tooltips and shortcuts.
- Techniques: sectorial, linear, single beam, compound; dual matrix and PA linear; TOFD; conventional UT.
- Geometries: plate, pipe, bar.
- Export: `.ondt` (OmniScan MX2, SX); `.law` (MX2, SX, X3, X4) when .ondt is not possible; transfer by USB/SD. Reports in HTML (per search summary of FAQ).
- OS: Windows 7/8/10; HASP USB key required. Price: not found.
- Open file format .nde FAQ exists: https://ims.evidentscientific.com/en/learn/resources/faqs/open-file-format-nde-faq (title seen only, not read).

### 2c. WeldSight
Source: https://ims.evidentscientific.com/products/software/weldsight [maker]
- Setup-to-report for PA, UT, TOFD welds; analysis tools (merged volumetric view, slice/projection cursors, stitching, linked B-scans, TOFD realignment and lateral-wave suppression).
- Embeds Eclipse BeamTool as its scan plan designer, with fabrication-code parameters.
- Reads `.nde` (X4, X3) and `.opd` (MX, MX2, SX). TFM/PCI analysis needs an X4. Free Viewer. Price: not found.

### Feature table
| Feature | Tool | yes/no/not found | Source |
|---|---|---|---|
| Step-by-step guided builder | X4 scan plan / ScanPlan | yes | https://ims.evidentscientific.com/products/software/scanplan |
| Same builder on PC and instrument | ScanPlan | yes | https://ims.evidentscientific.com/en/insights/make-the-most-of-your-omniscan |
| 3D model view | ScanPlan | yes | same |
| AIM check | ScanPlan | yes | same |
| Application presets | ScanPlan | yes | same |
| TFM/PCI and PWI groups | ScanPlan | yes | same |
| Export `.uset` | ScanPlan | yes | https://ims.evidentscientific.com/products/software/scanplan |
| Export `.ondt` / `.law` | SetupBuilder | yes | https://ims.evidentscientific.com/en/products/software/ndt-setupbuilder |
| Library of Evident probes/wedges | SetupBuilder | yes | same |
| User-defined probes/wedges | SetupBuilder | yes | same |
| TOFD planning | SetupBuilder | yes | same |
| TOFD planning | ScanPlan | not found | - |
| Tube/bar/nozzle/custom geometry | SetupBuilder | plate, pipe, bar only | same |
| Public price | all | not found (quote only) | X4 page |
| Dongle | ScanPlan: no. SetupBuilder: yes | per pages above |
| Independent user reviews/complaints | all | not found | searches returned vendor text only |

### User opinions
Only one vendor-published customer review (X3, one evaluator): likes AIM as a teaching/simulation aid and easier dual-array programming; no complaints. https://ims.evidentscientific.com/en/insights/tfm-and-other-major-advantages-of-the-omniscan-x3-flaw-detector-for-ndt-inspectors-customer-review . Treat as marketing. Independent forum opinions: not found.

---

## 3. Evident AIM (Acoustic Influence Map)

### What it computes
- A predicted sensitivity map over a chosen TFM zone for one wave set and one flaw type/orientation. Shows where a flaw would give strong TFM amplitude. Relative, not absolute. Source: white paper https://ims.evidentscientific.com/de/learn/white-papers/tfm-acoustic-influence-map [maker]

### Model behind it (published)
- Semi-analytical, ray-based, two-way pulse-echo response.
- Includes transmission/reflection at interfaces (incl. wedge to steel), geometric beam spread, material attenuation.
- Directional flaw = far-field scatter from a flat-bottom hole (Rayleigh-Sommerfeld integral). Non-directional = side-drilled-hole style; formula not detailed.
- Inputs listed: frequency, element count and pitch, wedge angle, aperture, steering angles, probe position. Other app note adds material velocity, specimen thickness/geometry, technique, wave sets, zone. https://ims.evidentscientific.com/en/applications/selecting-the-best-propagation-mode-for-a-reflector-using-the-aim-modeling-tool-for-tfm-total-focusing-method-inspection-1
- Source code / equations: not found.

### Wave sets
- White paper covers TT (pulse-echo), self-tandem TTT and TLT, double-skip TTTT.
- Other notes show TT, TTT, LLL; and seven self-tandem sets TT-T, TL-T, TL-L, LL-L, LT-T, TT-L, TT-TTT ("5T"). https://ims.evidentscientific.com/en/applications/using-the-sensitivity-index-of-the-acoustic-influence-map-aim-to-select-the-optimal-tfm-inspection-mode
- Full list in the software: not found.

### Flaw type and orientation
- Choose omnidirectional (small volumetric: porosity; smaller than wavelength) or planar (crack, lack of fusion); planar needs an angle in degrees; changing it updates the map. (X3 article https://ims.evidentscientific.com/en/insights/master-the-total-focusing-method-tfm-using-the-acoustic-influence-map-aim-software-tool ; app note above)

### Colour scale and Sensitivity Index (SI)
- Colour bands of 3 dB below each map's own peak (red 0 to -3 dB, orange -3 to -6, yellow -6 to -9...). Each map is normalised, so colours cannot compare setups. (app notes)
- SI = peak amplitude before normalisation, arbitrary units, proportional to predicted received voltage. Use it to compare wave sets. Examples: TT 41.42, TTT 13.89, LLL 2.18 (TT ~19x LLL). 5T 1.83 vs TL-T 0.41; measured gain difference ~19 dB, less than predicted. (app notes)
- MXU 5.10 change: SI rescaled to a more intuitive scale; before that, only good for comparing wave sets. https://ims.evidentscientific.com/en/insights/3-ways-acoustic-influence-map-better-mxu

### Recommended use (from Evident)
1. Make AIM maps for all relevant modes with correct flaw settings. 2. Shortlist modes that cover the zone (may need several). 3. Pick highest SI among those. (SI app note)

### Validation and limits (vendor-authored)
- Compared with experiments on SDH (TT, 5 MHz, 32 el.) and FBH (TTT vs TLT; peak ratio ~3.3 measured vs ~3.4 predicted) in the white paper; lack-of-fusion case (35°) agreed on mode ranking, but measured ratio smaller than predicted.
- Limits stated: absolute amplitude not reliable; coupling and nearby-mode interference cause differences; FBH model under-predicts tip diffraction of real lack-of-fusion; validated on limited flaw shapes and simple geometries.
- Near the probe, TTT may have weak corners (X3 article).
- MXU 5.10 added dual linear and dual matrix arrays on planar, circumferential OD, axial OD; better near-field accuracy. (3-ways article)

### Feature table
| Feature | Tool | yes/no/not found | Source |
|---|---|---|---|
| Per-wave-set sensitivity map | AIM | yes | white paper |
| Planar flaw angle input | AIM | yes | app notes |
| Omnidirectional flaw option | AIM | yes | app notes |
| Sensitivity Index | AIM | yes | SI app note |
| Curved parts (circ./axial OD) | AIM | yes (MXU 5.10, dual arrays) | 3-ways article |
| Absolute amplitude prediction | AIM | no (stated) | white paper |
| Mode conversion / multi-flaw-shape library | AIM | not found | - |
| Open model/equations | AIM | not found | - |
| Used on X4 on-board | AIM | mentioned only | X4 page |

---

## 4. UX patterns worth adopting

| Pattern | Why | Where seen |
|---|---|---|
| Fixed 4-step wizard: Part & Weld, Probes & Wedges, Groups, Scanning | Matches the way people think; low training | ScanPlan / X4 (https://ims.evidentscientific.com/en/insights/make-the-most-of-your-omniscan) |
| Same builder on phone/PC and file hand-off | Plan off-site, no re-learn | ScanPlan (same) |
| Application presets for probe/wedge/group | Fast start, fewer errors | ScanPlan (same) |
| Linked 3D/2D ray-trace view that updates as you edit | Instant check of coverage | SetupBuilder, BeamTool |
| Warnings tab listing pitfalls | Catches mistakes before use | BeamTool 11 (listing) |
| Side-by-side technique comparison with numbers (resolution, sensitivity) | Helps choose, not only draw | BeamTool 11 (listing) |
| Hover readout of beam path, time of flight, angle | Learn by pointing | BeamTool 11 "Workspace Information" (listing) |
| Switch axes: Cartesian vs Index/Depth/Scan | Matches NDT language | BeamTool 11 (listing) |
| Sensitivity map in fixed 3 dB bands + a separate single comparable number (SI) | Colours show coverage, number ranks modes | AIM (SI app note) |
| Flaw type and angle as two simple controls that redraw the map | Direct what-if | AIM (X3 article) |
| Three-step choose-mode rule: coverage first, then highest SI | Clear, teachable | AIM app note |
| Drawn custom geometry with snap/layers/coordinates | Handles odd parts | BeamTool (slideshare) |
| Zonal weld model, beams aimed at bevel zones | Weld coverage per zone | BeamTool ZONAL (slideshare) |
| HTML report with editable template and screenshot paste | Output people actually need | BeamTool, ScanPlan |
| Licence without dongle, free updates | Evident ScanPlan sells this as a plus; fits a free tool | ScanPlan page |

Gaps competitors leave (opportunities, not claims about users): no public price; no independent reviews found; AIM equations not published; ScanPlan has no TOFD (not found); SetupBuilder geometries limited to plate, pipe, bar.

## Not verified
- eclipsescientific.com official BeamTool page, BeamTool 11 date, price, and anything beyond the Environmental Expert text (seen via search summaries only).
- BeamTool screen layout details.
- Whether X4 on-board AIM matches X3/MXU AIM.
- Any independent user reviews or forum complaints (none surfaced).
- SetupBuilder export reports "HTML" and FAQ file details come from search summary only.
