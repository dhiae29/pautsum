<!-- The owner's brief of 2026-12-13, word for word except that the name is left out. Source of truth for the rebuild. -->

REBUILD BRIEF — UltraSim NDT (UT / PAUT / TOFD / TFM simulator)

Read this whole file before you do anything. Then start at Phase 0. Work in the phases below, in order. Stop at every STOP mark and wait for my answer.

1. Who I am and what I want

The owner is an NDT Level 2 inspector (ASNT SNT-TC-1A: UT, PAUT, MT, PT, RT, VT; some TOFD and LRUT), with 9+ years of field work on ASME B31.3 / API / ISO 10863 jobs. I also do frontend development.

You already built a first version of this simulator for me in this project. It is not good enough. The result is far from what I imagined:

The design looks 20 years old. It does not look like the software inspectors use today.
The technology and code are outdated.
The simulation itself is weak. It does not behave like real ultrasound, and an inspector would not trust it.

I want you to rebuild it from the ground up into a professional, modern, free tool that NDT inspectors anywhere in the world would choose over expensive commercial software. Use the old code only as a reference. Do not patch it.

Mission: a free, browser-based, offline-capable UT / PAUT / TOFD / TFM scan-plan designer and simulator. It must have real, validated physics, a modern professional interface, and a full library of probes, wedges, materials, weld types and component geometries.

2. Rules for how you work
Audit before you build. Read every file of the current project first (Phase 0).
Plan before you code. Write the spec and the plan, then STOP for my approval (Phase 2).
Keep the old version safe. Before you change anything, commit the current state and tag it legacy-v1, or copy it to /legacy. Never delete my old work without asking.
Small steps, each one verified. Every phase ends with passing tests, screenshots you have checked yourself, a short CHANGELOG.md entry and a git commit.
Physics must be real. Never show a decorative animation as if it were a simulation. Every model shows its level in the UI (for example "Ray model", "Beam field model", "Full-wave 2D"). Every model has validation tests against known formulas (section 7).
Ask me only when you are blocked. I am the domain expert, so use me to check physics and inspector workflow. Ask short, numbered questions, no more than 10 at a time. For everything else, choose a sensible default and write it down in docs/DECISIONS.md.
Report in short, simple English. After each step, tell me what you did, what works, what is next, and anything I must check. No long essays.
Verify versions. Before you install any library, check its current stable version. Do not assume from memory.
No copying. Learn workflows and physics from commercial tools, but do not copy their logos, names, icons, screenshots, colour schemes, file formats under licence, or manual text. Do not paste the text of paid standards (ASME, ISO, AWS, API). Reference them by clause number only, and let users enter their own limits.
Honesty label. The app must state clearly that it is a planning and training simulator, not a replacement for a qualified procedure or a performance demonstration.
3. Use every skill and tool that helps

First, list the skills, plugins and MCP tools installed in this Claude Code (for example with /skills and /mcp). Then use whatever fits each job. Names below may differ on my machine. Use the ones that exist and tell me which ones you used.

Job	Skills / tools to use if installed
Information gathering	Web search and web fetch, firecrawl (search / scrape / crawl), deep-research, research
Planning and specs	superpowers:brainstorming, superpowers:writing-plans, to-spec, codebase-design, domain-modeling
Design	frontend-design, design:design-system, design:design-critique, design:accessibility-review, design:ux-copy, dataviz
Coding	superpowers:executing-plans, superpowers:subagent-driven-development, superpowers:dispatching-parallel-agents, karpathy-guidelines, prototype
Testing and quality	superpowers:test-driven-development / tdd, superpowers:systematic-debugging, superpowers:verification-before-completion, webapp-testing or Playwright, code-review
ECC plugin (if installed)	Its planning, TDD, code-review, frontend and security skills and agents

Use sub-agents in parallel for independent research (for example, one agent per competitor tool) and for independent modules, so the work goes faster.

4. Phase 0 — Audit the current project
Read the whole repo: code, README, CLAUDE.md, any spec or notes, and git history.
Run the current app and take screenshots of every screen with Playwright. Save them in docs/audit/screens/.
Write docs/AUDIT.md with:
What I asked for originally (from the repo docs, commits and comments).
What exists and what actually works.
What is wrong: design, code structure, technology, physics accuracy, performance and missing features. Be blunt.
Which parts are worth keeping, such as data tables or correct formulas.
Give me a 10-line summary of the audit.

My original goals, which still stand:

Simulate ultrasonic waves and echoes in metals for UT, PAUT, TOFD and TFM.
Usable by every NDT inspector worldwide, and free, to break the high price of commercial tools like BeamTool.
The library must include all probes and wedges on the market, all ultrasonic beam types, and all weld types and component geometries: plates, pipes, nozzles, large axles and shafts, bolting, and more.
5. Phase 1 — Research (competitors, videos, physics)

Write all findings to docs/research/. Cite every source with its link.

5.1 Study today's professional software

Study what each tool does, how its workflow feels and how its screens are organised. Do not copy their look or assets.

Eclipse Scientific BeamTool (v10 / v11): "CAD for UT"; scan plans for linear and sectorial PAUT; TOFD PCS set from the crossover depth; pitch-catch including bevel reflections; zonal discrimination; TFM point-spread-function and focal-quality maps, extended to PA beamsets in v11.
Evident OmniScan X4 + ScanPlan PC software: a step-by-step scan-plan wizard with 3D modelling (Part → Weld → Probe/Wedge → Groups). NDT SetupBuilder: probe-set and group grids, compound scans (sectorial + linear).
Evident AIM (Acoustic Influence Map): TFM sensitivity map for each wave set (TT, LL, TTT, TLT…) and each flaw orientation, plus a Sensitivity Index so users can compare setups.
Eddyfi Capture (Gekko / Mantis / Panther): scan plan with multi-skip rays, crossing angles, near-field display and the angle between beam and bevel; sectorial, linear and compound scans; up to 8 groups; A / B / C / D / E / S / T views and echodynamic; top, side and 3D views; custom layouts; TOFD tools (lateral-wave straightening and removal); -X dB auto-sizing; 2D CAD import; calibration wizards. Capture v5.0 has a high-contrast UI for outdoor use.
CIVA (Extende / CEA): beam computation, ray-tracing zone coverage, sensitivity maps, full inspection simulation, DAC/TCG, POD, and (since 2025) a finite-element module.
Also look at Sonatest (WaveStudio / UTStudio+), Zetec UltraVision, Waygate / Baker Hughes, and any free or open-source UT tools you can find.

Output: docs/research/COMPETITORS.md containing a feature matrix (feature × tool × our priority) and a list of the best UX patterns to adopt.

5.2 Learn from YouTube

Search YouTube for tutorials and webinars, for example: "BeamTool scan plan tutorial", "OmniScan X4 scan plan", "Capture software TFM", "CIVA UT simulation", "AIM acoustic influence map webinar", "TOFD PCS calculation", "PAUT weld inspection scan plan", "FMC TFM wave sets explained". Use the official channels (Evident, Eclipse Scientific, Eddyfi, Extende, Sonatest, Zetec) and good NDT training channels.

Read the titles, descriptions, chapters and transcripts wherever a tool can give them to you.
If you cannot watch a video, say so. Put the 15 most useful links in docs/research/VIDEOS.md with one line each on why it matters. I will watch them and tell you what I see. I can also put screenshots in docs/reference-screens/ for you to study.
5.3 Physics and standards references

Collect reliable references on: Snell's law and mode conversion, critical angles, near field and beam spread, phased-array delay laws, Rayleigh–Sommerfeld / multi-Gaussian beam models, Kirchhoff and GTD scattering, TOFD geometry, FMC/TFM and wave sets, elastodynamic FDTD, and attenuation.

Standards to reference by clause only: ASME V Art. 4 (including its PAUT, TOFD and TFM appendices), ASME B31.3, ISO 13588 (PAUT), ISO 10863 (TOFD), ISO 23864 (FMC/TFM), ISO 18563 (PA equipment), ISO 19285 and ISO 15626 (acceptance), AWS D1.1, API 5UE.

Check the current edition of each standard before you cite it.

Output: docs/research/PHYSICS.md with formulas, sources and the validation cases you will use.

6. Phase 2 — Spec, architecture, design system, plan → STOP

Write these files, then STOP and wait for my approval:

docs/SPEC.md — every feature, marked MVP or Later.
docs/ARCHITECTURE.md — modules, data flow, compute strategy.
docs/DESIGN_SYSTEM.md — tokens, components, layouts. Include 2–3 visual directions as clickable HTML mockups or screenshots so I can pick one.
docs/PLAN.md — milestones with acceptance criteria.
CLAUDE.md — the project rules from this file, kept short, so every future session follows them.
6.1 Product scope (put this in the spec)

A. Projects

Create, save and open projects (versioned JSON), plus templates.
Units in mm or inch. Store SI internally; display in the user's choice.
Undo/redo for everything.
Shareable link (state encoded in the URL) and export/import.

B. Components and welds

Plate; pipe (circumferential and longitudinal welds, OD/ID scanning); nozzle (set-on / set-in); T, K and Y joints; fillet welds.
Large axles and shafts (bore, shoulders, keyways); bolts and studs (thread profile); flanges; forgings; curved and tapered surfaces; counterbore.
Weld bevels: square, single-V, double-V (X), single-U, double-U, J, double-J, K, bevel with land, narrow-gap. Parameters: root gap, root face, cap and root reinforcement, misalignment (hi-lo) and HAZ width.
Import 2D profiles from DXF. 3D (STEP / STL) comes later.

C. Materials

Longitudinal and shear velocity, density, attenuation versus frequency, and an anisotropic flag (austenitic / dissimilar welds, as a later model).
Wedge materials (Rexolite, polystyrene, high-temperature wedges), water and couplants.

D. Probes and wedges library (very important)

Conventional: single-element straight and angle beam, dual, TOFD.
Phased array: linear, matrix, dual linear (DLA), dual matrix (DMA), curved and annular.
Probe parameters: frequency, bandwidth, number of elements, pitch, gap, elevation.
Wedge parameters: angle, velocity, first-element height, primary and secondary offsets, roof angle, and curvature (AOD / COD contour).
Fill the library from public manufacturer datasheets (Evident, Eddyfi, Sonatest, Zetec, Imasonic, Doppler, Vermon and others). Store only technical parameters, and record the source link and date for each entry. Do not copy catalogue pages.
Build a JSON schema with validation (zod), an editor for custom probes and wedges, CSV/JSON import, and search and filter.

E. Scan-plan designer

Beam types: sectorial, linear (E-scan), compound, single angle, conventional UT; pitch-catch and tandem; TOFD pairs and zoned TOFD; FMC/TFM.
Focusing: true depth, half path, projection (offset) and focal plane. Settings for active aperture, first element, angle range and step, index offset and skew.
TOFD: PCS from the chosen crossover depth (default 2/3 t), with lateral-wave and back-wall dead zones and multiple zones for thick walls.
Multi-skip ray tracing (direct, 1st and 2nd leg) with reflections from the back wall, the bevel and curved ID/OD.
Weld and HAZ coverage overlay, a coverage % figure and gap highlighting.
Incidence angle on the bevel, with a perpendicularity check for lack-of-fusion.
Near-field markers, the -6 dB beam envelope and mode-conversion warnings.

F. Inspection simulation

Flaws: SDH, FBH, notches, planar cracks (root, toe, transverse, embedded), lack of fusion, lack of penetration, porosity clusters and slag. Each has position, size, tilt and skew.
Synthetic A-scan, S-scan (true-depth corrected), B, C, D and E scans; TOFD B-scan (lateral wave, back wall, tip diffraction with phase reversal); TFM images per wave set.
Grain noise, TCG/DAC, gain in dB and gates A, B and I.
Sizing tools: -6 dB drop and tip diffraction.

G. TFM tools

Sensitivity map per wave set and flaw orientation (AIM-like, built from our own model).
Point-spread function and focal-quality map.
Grid resolution and amplitude-fidelity check against the TFM standards. Look up the exact limits; do not guess them.

H. Code helpers

Essential-variables checklist per technique.
Fields where users enter the acceptance limits from their own copy of the code.
Never reproduce text from the standards.

I. Reports and exports

Scan-plan PDF: drawings with dimensions, beam coverage, probe/wedge data, focal-law table and essential-variables table, plus a field for my company logo.
PNG export of every view, focal-law CSV and the project JSON.

J. Training mode

Guided tutorials and "explain this" panels showing the formula behind each number.
An animated full-wave mode, so trainees can see wavefronts, refraction, mode conversion and diffraction.

K. Reach

Free, no login, no paid APIs, open-source licence.
Installable PWA that works fully offline.
English first, built ready for French and Arabic (RTL).
7. Physics engine — the core (must be strong)

Build the physics as a pure TypeScript / WGSL package with no UI code, fully tested. Use four levels:

Ray model: Snell's law at every interface, L↔S mode conversion, critical angles, reflections from the back wall, bevels and curved surfaces. Delay laws are solved by Fermat's principle (minimum time of flight) through the wedge and the part.
Beam field model: pressure field from each element by Rayleigh–Sommerfeld / point-source superposition or multi-Gaussian beams, including element directivity, transmission coefficients, attenuation and focusing. Outputs: field maps, -6 dB contours and focal spot size.
Signal model: a Gaussian-modulated pulse with set frequency and bandwidth; flaw responses from Kirchhoff / GTD approximations; noise; time-corrected gain. These produce every scan view above, plus FMC data and TFM images.
Full-wave model: 2D elastodynamic finite differences on a staggered grid, running on WebGPU compute shaders, with absorbing boundaries. It shows real wavefronts, mode conversion, creeping waves and crack-tip diffraction. Fallback: WebGL2 or WASM / Web Workers.

Validation (required): create docs/VALIDATION.md and automated tests with golden numbers and tolerances. At least:

Snell's law and refracted angles. First and second critical angles for Rexolite (VL ≈ 2337 m/s) into steel (VL ≈ 5920, VS ≈ 3240 m/s) should come out at about 23.25° and 46.16°.
Near-field length (circular N = D²f / 4c; rectangular with the proper aspect-ratio factor) and -6 dB beam spread.
Linear-array delay laws for steering and focusing, checked against analytic values.
TOFD: PCS = 2·d·tan θ for crossover depth d; tip depth d = √((c·t/2)² − S²), with S = PCS/2 and t = time of flight in the part.
Times of flight to SDHs in a calibration block, compared with hand calculations.
TFM image of a point reflector compared with its expected position and resolution.
Where you can, compare against published results from papers or vendor application notes. Record any differences.

Show me the validation table at the end of every physics phase.

8. Design — modern, professional, field-ready
Look: 2026-level engineering software. Clean, dense but calm, with sharp typography. Dark theme by default (high contrast for field use) plus a light theme.
Layout: dockable panels. Left: project tree. Centre: 2D section view and 3D viewport. Right: properties inspector. Bottom: A-scan and data views. Saved layouts.
Workflow: a step-by-step wizard (Component → Weld → Material → Probe/Wedge → Groups → Coverage check → Flaws → Report) and free editing for experts.
Interaction: command palette (Ctrl+K), keyboard shortcuts, numeric inputs with units and drag-to-scrub, live validation (for example, the HAZ turns red where it is not covered), synchronised cursors across all views, measuring tools.
Visual details: Inter or IBM Plex Sans for text, JetBrains Mono with tabular numbers for values. Semantic colour tokens. An industry-style amplitude palette (0–100% FSH), a TOFD grayscale, and colour-blind-safe beam colours.
Quality: WCAG 2.2 AA, full keyboard use, 60 fps interaction. Heavy computation runs off the main thread, so the UI never freezes.
Devices: desktop first, usable on field tablets, read-only viewing on phones.
Use the design skills from section 3. Run a design critique on your own screens before showing them to me.
9. Technology (default; confirm current versions)
App: Vite + React + TypeScript (strict).
State: Zustand with undo/redo.
UI: Radix / shadcn-ui + Tailwind CSS.
3D: three.js / react-three-fiber (WebGPU renderer where available).
2D views: custom Canvas / WebGL renderers.
Compute: WebGPU compute (WGSL) with WebGL2 / WASM / Worker fallback.
Data: zod schemas, versioned project files.
PDF: pdf-lib or print CSS.
PWA: vite-plugin-pwa. i18n: i18next.
Testing: Vitest (unit + physics validation) and Playwright (end-to-end + visual screenshots).
Code quality: ESLint + Prettier, GitHub Actions CI.
Hosting: static (Cloudflare Pages / GitHub Pages / Netlify).
Folder structure: packages/core (geometry, units, materials, library), packages/physics (ray, beam, signal, fdtd), packages/render (2D/3D), apps/web (UI). If something different is better, explain why in docs/DECISIONS.md.
10. Build phases (after I approve Phase 2)
Phase	Deliverable	Done when
3 Foundation	New skeleton, design system, app shell, units, save/load, CI	App runs, tests green, screenshots reviewed
4 Geometry + libraries	Components, welds, materials, probes and wedges with editor	All weld types draw correctly; library searchable
5 Ray model + scan plan	PAUT S/L/compound, UT, TOFD PCS, multi-skip, coverage %, 2D + 3D views	Ray validation tests pass; coverage matches hand checks
6 Beam + signals	Beam fields, flaws, A/S/B/C/D/E and TOFD views, TCG, sizing	Validation table OK; I review it as an inspector
7 FMC/TFM	FMC synthesis, TFM per wave set, sensitivity map, PSF	Point-reflector tests pass
8 Full-wave	WebGPU FDTD animation mode with fallback	Runs smoothly on a normal laptop
9 Polish + release	Reports, PWA offline, i18n-ready, accessibility, performance, docs, landing page	Lighthouse ≥ 90, no console errors, works offline in Chrome, Edge, Firefox and Safari

At the end of every phase, show me a demo: screenshots and how to run it, the test results, and what is next.

11. Start now

Begin Phase 0. List the skills and tools you found, then audit the project and give me the summary.
