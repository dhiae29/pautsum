# UltraSim NDT: Build Roadmap for Claude Code

Dec 10, 2026

> Review notes from the Phase 0 audit are kept in AUDIT.md, section 6 ("Notes on this roadmap"). They do not change this text until the user approves them.

## 1. Mission and ground rules

UltraSim NDT is a free, open-source, browser-based ultrasonic simulator covering conventional UT, PAUT, TOFD and TFM. Any inspector should be able to open it on a phone or an old laptop, offline, with no account and no licence fee. It exists to replace desktop simulators that cost thousands of dollars and are out of reach for most inspectors, trainers and students outside rich markets.

### Who it serves

- Inspectors preparing for Level 2 and Level 3 exams.
- Technicians planning a scan: probe, wedge, focal laws, coverage, TOFD pair spacing.
- Trainers who need to show beam behaviour, diffraction and imaging in class.
- Students and engineers who have never touched a PAUT instrument.

**What it is not.** It is a planning and training aid, not a qualified procedure tool. Say so on the first screen and in every exported report.

### Principles Claude Code must follow

1. **Physics first, graphics second.** Every plot comes from a computed model. Every model has a Theory panel showing its formulas and citing a source.
2. **Free to run.** Static files only: no server, no login, no tracking. After the first visit it works offline (PWA).
3. **Fast on weak hardware.** Heavy maths runs in Web Workers. The UI never freezes while an image is computing.
4. **Honest accuracy.** Name each model's limits (ray-based, no mode conversion, flat surfaces, and so on) in the UI. Ship a Validation page that compares outputs against published results.
5. **Inspector vocabulary.** Use the terms of ISO 16810, EN ISO 13588 and ASME Section V. Units switch between mm and inch.
6. **Open by default.** Permissive licence on the code, open licence on data and lessons, contributions welcome.

### First task: audit before adding

The code has already been started. Before writing any feature:

1. Read every existing file and write AUDIT.md: what exists, what works, what is physically wrong, what is duplicated.
2. Add tests for the physics that already exists (Snell's law, beam angle, time of flight) before touching it.
3. Keep what works. Refactor into the modules in section 2. Rewrite from scratch only if the audit says the base cannot be saved, and say why in AUDIT.md.
4. Show the audit to the user and wait for a go-ahead on the refactor plan.

## 2. Architecture and tech stack

The app is a static site. All physics lives in a pure TypeScript core with no DOM access, so it can be unit-tested in Node, reused in a command-line tool, and run inside Web Workers.

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript, strict mode | Catches unit and index mistakes in numerical code |
| Build | Vite | Static output, fast dev loop, easy code splitting |
| UI | Svelte or Preact (pick one, keep the bundle small) | Inspectors often have slow phones and poor connections |
| Drawing | Canvas 2D for A-scans and S-scans, WebGL2 for large images | Smooth zoom and colour palettes on big TFM images |
| Heavy compute | Web Workers; WASM (Rust) for FMC and TFM; WebGPU when present | Keeps the UI responsive; WebGPU is optional, never required |
| Offline | PWA: service worker with precached shell | Works in plants and workshops with no signal |
| Tests | Vitest for unit tests, Playwright for end-to-end | Physics regressions must fail the build |
| i18n | Message files per language; RTL support from day one | Arabic, French, Spanish, Portuguese, Russian, Chinese, English at least |
| Hosting | GitHub Pages or Cloudflare Pages (free) | Zero running cost |

### Module layout

```
ultrasim/
  packages/core/        pure physics, no DOM
    materials/          velocity, density, attenuation tables (JSON + source)
    refraction/         Snell, critical angles, mode conversion, wedge geometry
    probe/              element layout, pitch, aperture, near field, beam spread
    focal-laws/         steering, focusing, delay and amplitude laws
    ascan/              pulse model, DAC and TCG, echo synthesis
    tofd/               PCS, lateral wave, back-wall, diffracted tips, depth
    fmc-tfm/            FMC synthesis, TFM, PCI, multi-view, GPU kernels
    geometry/           plate, weld bevel, pipe, nozzle, flaw models
    validation/         reference cases with expected numbers
  apps/web/             the site: panels, canvases, routing, i18n
  apps/cli/             optional Node tool that reuses core
  docs/                 theory notes, lessons, validation report
  AUDIT.md  ROADMAP.md  CHANGELOG.md
```

### Performance rules

- Never run FMC or TFM on the main thread.
- Use the reciprocity of pulse-echo FMC data: signal (tx = i, rx = j) equals (tx = j, rx = i), so only about half the matrix needs computing or storing.
- Cache focal laws and TFM travel-time tables; recompute only when geometry changes.
- Detect the device at start and choose image resolution automatically. Offer a Low, Medium, High setting.
- Use Float32Array and transferable buffers between the UI and workers.

### Accessibility

- Colour palettes safe for colour-blind users, plus a grayscale option.
- Keyboard control for every slider.
- Large touch targets for gloved hands and phones.
- Dark and light themes. Dark is the default, since many inspectors work in dim areas.

## 3. Physics core: what to implement and how

Build these in order. Each model gets unit tests, a Theory panel, and an entry in the Validation page. Where a formula is marked verify, check it against a primary source before shipping.

### 3.1 Materials and interfaces

Store every material as an editable record: longitudinal velocity, shear velocity, density, attenuation, and a source field. The numbers below are approximate typical values to seed the library. Replace them with cited values and let the user override any of them.

| Material | Long. velocity (m/s) | Shear velocity (m/s) | Density (g/cm³) |
|---|---|---|---|
| Carbon steel | 5900 | 3230 | 7.85 |
| Aluminium | 6320 | 3130 | 2.70 |
| Acrylic (Perspex) wedge | 2730 | 1430 | 1.18 |
| Rexolite wedge | 2330 | 1160 | 1.05 |
| Water | 1480 | none | 1.00 |

Acoustic impedance and the pressure reflection and transmission coefficients at a normal-incidence interface:

$$Z = \rho c, \qquad R = \frac{Z_2 - Z_1}{Z_2 + Z_1}, \qquad T = \frac{2 Z_2}{Z_1 + Z_2}$$

### 3.2 Refraction and wedge geometry

Snell's law, with the velocity of each wave mode on each side:

$$\frac{\sin\theta_1}{c_1} = \frac{\sin\theta_2}{c_2}$$

- Compute the first critical angle (longitudinal refracts to 90 degrees) and the second critical angle (shear refracts to 90 degrees). Warn the user when the wedge angle sits outside the range that gives a clean shear wave.
- Wedge model: angle, length, height of the first element, exit point, wedge delay. Compute the true index point and the refracted angle as the user moves the probe.
- Let the user pick the mode (L or S) and see the other mode as a faint secondary beam when it exists.

### 3.3 Conventional UT: beam and A-scan

$$\lambda = \frac{c}{f}, \qquad N = \frac{D^2 f}{4c} \;\text{(circular)}, \qquad \sin\gamma_{-6\,\mathrm{dB}} \approx 0.51\,\frac{\lambda}{D}$$

- Rectangular crystals need their own near-field shape factor. Look it up in a reference and cite it.
- Draw the beam envelope at −6 dB and −20 dB, the near-field limit, and the focal zone for focused probes.
- Synthesize the A-scan: a Gaussian-windowed tone burst with the probe's centre frequency and fractional bandwidth, plus echoes from each reflector at its time of flight, scaled by beam amplitude, reflection coefficient, distance and attenuation.
- Add gates, DAC and TCG curves, gain in dB, and a repeatable grain-noise option with a visible random seed.
- Reference blocks to include: V1 (IIW), V2, step wedge, and a user-built block with side-drilled holes and flat-bottom holes.

### 3.4 PAUT: array, focal laws, beam and S-scan

The beam of a linear array is the sum of its elements. Start with the far-field array factor and the element directivity, then move to the near-field point-source sum.

$$AF(\theta) = \sum_{n=1}^{N} w_n\, e^{\,j k x_n (\sin\theta - \sin\theta_s)}, \qquad \text{no grating lobe if } \frac{p}{\lambda} < \frac{1}{1 + |\sin\theta_s|}$$

Focal law for a focal point P and element positions x_n: compute the path length from each element to P (through the wedge, using Fermat's principle to find the refraction point on the interface), then delay each element so that all wavefronts arrive together.

$$\tau_n = \frac{r_{\max} - r_n}{c}$$

- Support linear (electronic) scans and sectorial scans, with true-depth, half-path and projection focusing.
- Show the beam as a field map (pressure in dB) in the part cross-section, not only as a line.
- Show grating lobes, side lobes and the loss of amplitude at large steering angles. Inspectors need to see why a setup fails.
- S-scan synthesis: for each steering angle compute the A-scan, then draw the sector image in true geometry with a colour palette and a gain control.
- Coverage view: draw which weld zones each angle covers, with skip legs, for a given probe position. This is the feature inspectors miss most in free tools.

### 3.5 TOFD

Geometry for a probe pair with centre separation 2S, a tip at depth d, and a wedge delay t₀:

$$t = \frac{2\sqrt{S^2 + d^2}}{c} + t_0, \qquad d = \sqrt{\left(\frac{c\,(t - t_0)}{2}\right)^2 - S^2}$$

- The lateral wave arrives at 2S/c, the back-wall echo at 2√(S²+T²)/c, and diffracted tip signals between them.
- Choose PCS so the beams cross near two thirds of the wall thickness, then let the user change it and see the effect on depth accuracy.
- Draw the A-scan and the D-scan (grey-scale image along the scan axis). Diffractors appear as hyperbolic arcs. Planar flaws show an upper and a lower tip.
- Phase behaviour: the upper-tip signal is opposite in phase to the lateral wave and the lower-tip signal has the same phase (verify against a primary source and show it as a toggle).
- Show the dead zones under the lateral wave and near the back wall, computed from the pulse length. This is the most useful teaching output of a TOFD simulator.
- Add hyperbolic cursors, a straightening function for the lateral wave, and an SAFT option later.

### 3.6 FMC and TFM

Full matrix capture records every transmit and receive element pair. TFM then focuses at every image pixel. The method was set out by Holmes, Drinkwater and Wilcox in 2005.

$$I(x, z) = \left| \sum_{i=1}^{N} \sum_{j=1}^{N} h_{ij}\!\left(\frac{\lvert \mathbf r - \mathbf x_i \rvert + \lvert \mathbf r - \mathbf x_j \rvert}{c}\right) \right|$$

Here h_ij is the analytic (Hilbert) signal of transmit element i and receive element j, so the sum is coherent and the magnitude is taken at the end.

- Step 1: a forward model that generates FMC data for a user-defined set of scatterers. It sums, for each pair, delayed pulses with the element directivity and spreading loss.
- Step 2: TFM on that data for a direct contact (single medium) case.
- Step 3: travel times through a wedge or water path, using Fermat's principle on a flat interface.
- Step 4: multi-mode TFM (direct, half-skip, full-skip, mode-converted paths), following the multi-mode method of Zhang, Drinkwater and Wilcox (2010).
- Step 5: image quality tools: point-spread function, resolution, dynamic range, and the effect of aperture and element count.
- Optional: plane-wave imaging, and coherence-based weighting (sign coherence, phase coherence).
- Show the user what TFM costs: signals needed, pixels, operations, and estimated time on this device.

### 3.7 Flaw models

- Point scatterer and side-drilled hole (same response in all directions in 2D).
- Planar flaw with specular reflection plus two diffracting tips. Controls: height, tilt, depth, position.
- Back wall and corner trap with the correct angle dependence.
- Weld bevel geometries (V, double V, narrow gap) with lack-of-fusion planes at the bevel.
- Later: volumetric flaws (porosity, slag), rough surfaces, coarse grain noise.

### 3.8 Geometry library: welds, plates, shafts, bolts and every other component

An inspector does not only test flat plate. The simulator must let the user pick or draw whatever is on the bench, and then trace beams through it. Treat geometry like the probe library: a catalogue of parametric generators plus a free drawing mode.

#### How geometry is represented

- A profile: a closed 2D outline (lines and arcs) with named regions, each region assigned a material. Cladding, buttering, weld metal and base metal are separate regions with their own velocities.
- A sweep that turns the profile into a part: extrusion (plate, weld along its length, rail, beam section), revolution (pipe, shaft, axle, bolt, disc, nozzle), or later a 3D mesh import for free-form parts.
- The first release traces beams in the 2D profile. Revolution parts add the curvature corrections below. True 3D comes last.
- Ray tracing handles any number of straight or curved boundaries: refraction by Fermat's principle at interfaces, reflection with mode conversion off boundaries, and skip counting.
- Every generator is a pure function (parameters in, profile out) with tests: the outline is closed, does not cross itself, and its area matches an independent calculation.

#### Weld joints (profile generators)

| Family | Variants to include | Parameters |
|---|---|---|
| Butt, groove | Square (I), single V, double V (X), single bevel, double bevel (K), single U, double U, J, single J, narrow gap (very small bevel angle) | Thickness, bevel angles, root gap, root face (land), U radius, cap width, reinforcement height, backing strip, offset and misalignment |
| T-joint | Full penetration (double bevel or single bevel), partial penetration, fillet, with or without back gouging | Web and flange thickness, bevel, throat, leg lengths |
| Corner and lap | Corner groove, corner fillet, lap fillet, plug and slot | Thickness, overlap, leg lengths |
| Pipe | Circumferential butt, longitudinal seam, spiral (helical) seam, HFW and ERW seam | OD, wall, bevel, counterbore, ovality, hi-lo |
| Branch | Set-on, set-in, set-through, with and without reinforcing pad, forged nozzle, weld-o-let and sock-o-let | Header and branch OD and wall, angle, pad size |
| Dissimilar and clad | Dissimilar metal welds with buttering, weld overlay, cladding with disbond check, austenitic and cast stainless welds | Region materials, grain orientation (anisotropy), buttering thickness |
| Special processes | Electroslag and electrogas, friction stir, laser and hybrid, flash butt and aluminothermic rail welds, resistance spot and stud welds, additive-manufactured joints | Process-specific geometry; spot weld nugget size and indentation |
| Repairs | Excavation and re-weld, local grinding | Depth, length, slope |

Each weld profile also defines its zones (root, hot pass and fill, cap, heat affected zone, bevel faces) so coverage can be reported zone by zone, as the weld standards describe.

#### Plates, sections and product forms

| Group | Examples |
|---|---|
| Flat products | Plate, strip, clad plate, tapered and stepped plate, laminated plate (lamination grid scan), welded tailored blanks |
| Sections | Angle, channel, I and H beam, T-section, hollow section, rail (head, web, foot), bridge girder details |
| Bars and solids | Round bar, square bar, billet, block, forging, casting, bore of a solid disc |
| Tubes and pipe | Straight tube, pipe by size and schedule, elbow and bend (intrados and extrados), tee, reducer, flange, valve body, heat exchanger tube and tubesheet weld, boiler tube |
| Pressure parts | Cylindrical shell, torispherical, ellipsoidal and hemispherical heads, nozzle, manway, tank shell, tank floor and annular plate |
| Rotating parts | Solid and hollow railway axle, wheel (rim, web, hub), turbine and generator shaft, crankshaft, stepped shaft with fillets and keyway, disc with bore |
| Fasteners | Bolt, stud, threaded rod, anchor bolt, wind-turbine flange bolt, pressure vessel stud, pin, rivet |
| Light structures | Composite laminate (layup, delamination, disbond, porosity), sandwich panel, aircraft skin with stringer and fastener holes, wind turbine blade root and spar cap |
| Other | Chains, springs, additive-manufactured parts, concrete and rock (low frequency), anything the user draws or imports |

Parametric size tables hold standard dimensions (pipe sizes and wall schedules, flange dimensions, ISO metric and inch thread forms, common axle and bolt sizes). Cite the standard each table follows and enter dimensions only, never the standard's text.

#### Curvature and revolution corrections (implement and test)

In a pipe or shaft of outer radius R_o and inner radius R_i, a beam leaving the outer surface at refracted angle θ_o meets the inner surface at an incidence angle θ_i given by the law of sines:

$$\sin\theta_i = \frac{R_o}{R_i}\,\sin\theta_o, \qquad \text{the beam reaches the inner surface only if } \sin\theta_o \le \frac{R_i}{R_o}$$

- On convex surfaces the true angle at the inner wall is larger than the angle at the probe, and the skip distance changes. Show both angles, and warn when the beam cannot reach the inner wall.
- Curved wedge contact: compute the air gap under a flat wedge on a small-diameter surface and warn when coupling will fail. Offer contoured wedges from the library.
- Concave and convex entry surfaces shift focus and beam spread. Model them as cylindrical lenses at the interface.
- For shafts and bolts, beam spread along a long axial path and reflections from thread roots, shoulders and keyways decide what is visible. Draw them.

#### Components that need their own workflow

| Component | What the simulator must let the user do |
|---|---|
| Solid and hollow axles, shafts | Scan from the end face with straight and angled beams, rotate the part, place transverse fatigue cracks at fillets, keyways and shoulders, see the dead zone near the end face and the shadow behind each step |
| Bolts, studs, anchor bolts | Scan from the bolt head or end face, show beam spread along the shank, threads as repeating reflectors, flaw at the first engaged thread, at the thread run-out and at the head-to-shank fillet, with mode conversion at the thread flanks. Support very long bolts |
| Rails and rail welds | Probe positions on head, web and foot, 0, 37, 70 degree beams, welds and head checks |
| Plates | Lamination and thickness mapping, grid scan, corrosion mapping with wall loss patches, hydrogen damage (stepwise cracking) patterns |
| Pipes and elbows | Circumferential coverage, skip distances on curved walls, wall loss maps, extrados and intrados differences |
| Nozzles | Set-on and set-in beam access from the shell and the branch, with the curved intersection |
| Forgings and castings | Straight beam grid, angle beam from several faces, coarse grain attenuation and noise setting |
| Composites | Layer-by-layer velocity and attenuation, delamination at depth, porosity zones, disbond under a stiffener |

#### Typical flaws per geometry (flaw presets)

- Welds: lack of root penetration, lack of side-wall fusion at the real bevel angle, lack of inter-run fusion, slag, porosity, cracks at toe, centreline and heat affected zone, transverse cracks, undercut, root concavity, burn-through, misalignment (hi-lo).
- Plates and pipes: lamination, wall loss, pitting, inclusions, stepwise hydrogen damage.
- Shafts and axles: fatigue cracks at fillets, keyways and bores, and at press-fit edges.
- Bolts: fatigue cracks at thread roots and head fillet, corrosion pits, lack of thread engagement.
- Forgings and castings: flakes, bursts, shrinkage, porosity, inclusion clusters.
- Composites: delamination, disbond, porosity, impact damage.

#### Calibration and reference blocks to include as geometries

V1 (ISO 2400), V2 (ISO 7963), basic calibration blocks and side-drilled hole blocks as described in the ASME code, step and wedge blocks, notch blocks, TOFD and PAUT resolution blocks, curved calibration blocks for pipe, and a user-built block. Check each standard for its current edition and dimensions before use.

#### Geometry editor

- Pick from the catalogue, then change parameters with sliders and number fields. The drawing and the dimensions update live.
- Draw mode: polyline and arc tools with snapping, dimension entry, and region painting for material. Import a simple DXF or SVG outline for parts that are not in the catalogue.
- Mirror, rotate, copy and parametric "thickness" and "radius" variables, so a user can sweep a parameter and watch the beam coverage change.
- Save parts to the user's own library and export them as a small JSON file.

## 4. Phased roadmap with gates

Work in this order. A phase is finished only when its gate passes in CI. Do not start the next phase on a failing gate. After each phase, tag a release and write a short changelog entry.

### Phase 0: audit and foundations

- **Deliver:** AUDIT.md, repo structure from section 2, strict TypeScript, linting, Vitest and Playwright set up, CI on every push, licence file, PWA shell, i18n skeleton with RTL, materials library with sources.
- **Gate:** the build is green, the app loads offline, and the old code's physics is covered by tests.

### Phase 1: conventional UT

- **Deliver:** material and wedge editor, library schema with generic probe and wedge builders (section 5), Snell calculator with both critical angles, beam plot with near field and −6 dB spread, A-scan with gates, DAC and TCG, V1 and V2 blocks, user-built blocks, plate and block geometry generators (section 3.8).
- **Gate (hand-checkable numbers):**
  - Acrylic to steel longitudinal first critical angle is about 27.6 degrees, and second critical angle (shear) about 57.7 degrees.
  - A 36 degree acrylic wedge on steel gives a refracted shear angle of about 44.1 degrees.
  - Near field of a 10 mm circular crystal at 5 MHz in steel (5900 m/s) is about 21.2 mm.
  - The echo from a 100 mm thick steel back wall arrives at 2 × 100 mm / 5.9 mm per µs, about 33.9 µs.
- **Note (2026-12-11):** the angle gates above assume acrylic at 2730 m/s. The library's cited acrylic value is 2750 m/s, which gives 27.8°, 58.4° and 43.7°. The gate cases set 2730 explicitly; the app uses the library value. See DECISIONS.md.
- **Progress (2026-12-11):** Phase 1a delivered Snell and critical angles, wedge geometry and delay, wedge-to-part and skip-bounce losses, circular-piston beam (−6 and −20 dB, near field with wedge correction), A-scan with gain, gates A and B, DAC and TCG, flat plate with SDH and FBH, grain noise with seed, editable velocities. Phase 1b delivered the library schema with generic probe and wedge builders, five seeded records and the CI checker; rectangular crystals (near field with the published k table, checked against the exact on-axis field); 2D profiles of lines and arcs with plate, step-wedge and V1 generators; a ray tracer with reflections on lines and arcs; the V1 R100 echo; saving and loading setups as JSON. **Open, blocked on data:** the V1 holes, slots and step, and the whole V2 outline, are not in any public source we could check (see DECISIONS.md, 2026-12-11 Phase 1b). They need ISO 2400 and ISO 7963 drawings read by someone with access, entering dimensions only. Phase 1 is closed except for those block features.
- **Not done in 1b, moved:** L↔S mode conversion at boundaries in the ray tracer (Phase 3 with the Fermat engine); multiple materials per profile (Phase 3 welds); setup links in the URL (Phase 7 sharing).

### Phase 2: TOFD

- **Deliver:** probe-pair editor, PCS helper, A-scan and D-scan, lateral wave, back wall, tip diffraction with hyperbolic arcs, depth calculator with wedge delay, dead-zone display, flaw editor.
- **Gate:** for a 25 mm steel plate and a 60 degree beam focused at two thirds depth, PCS is about 57.7 mm, the lateral wave arrives near 9.8 µs and the back wall near 12.9 µs. Depth from the arrival time returns the flaw depth set by the user within the display resolution.
- **Progress (2026-12-11):** delivered the probe-pair editor (frequency, crystal, bandwidth, refracted angle, wedge material and height, PCS with a 2T/3 helper), wedge delay t0 from the wedge geometry, the RF A-scan and grey D-scan computed in a Web Worker, lateral wave, back wall and mode-converted back wall, tip diffraction with hyperbolic arcs, a click-to-place hyperbola cursor with depth from time, dead zones from the pulse model, shadowing of the back wall and lateral wave by cracks, and a flaw editor (crack, pore, SDH; offset from the pair centre, depth, size, extent along the scan) with true-versus-measured depth. **Gate results:** PCS 57.74 mm, lateral wave 9.79 µs, back wall 12.95 µs (in-part times); a 15 mm tip inverts to 14.97 mm with one sample worth 0.075 mm. **Amplitudes are illustrative** (no diffraction coefficients yet); the Theory panel says so. **Moved:** non-symmetric pairs, lateral-wave straightening and SAFT to Phase 5 (planner) or later.

### Phase 3: PAUT

- **Deliver:** array editor (elements, pitch, width, frequency, bandwidth), seeded phased array probes and wedges from the three priority manufacturers in section 5, wedge, focal law engine with Fermat refraction, field map of the beam, linear and sectorial scans, S-scan image, grating-lobe warnings, coverage map over a weld bevel, the butt weld, T-joint, pipe and nozzle generators with curvature corrections (section 3.8).
- **Gate:** delays are symmetric for a 0 degree unsteered law, increase monotonically for steered laws, and match an independent brute-force travel-time search. Grating lobes appear exactly where the grating-lobe formula predicts them.
- **Progress (2026-12-12):** delivered the array editor, wedge and water path, focal laws with Fermat refraction, beam map, sector and linear scans, S-scan image, grating-lobe warnings and the second leg. The gate cases pass on the Validation page. **Not done:** coverage map over a weld, weld, T-joint, pipe and nozzle shapes, L↔S mode conversion, library wedges (their dimensions are not published; one array probe is in the library), setup files for PAUT and TFM.

### Phase 4: FMC and TFM

- **Deliver:** the forward model, TFM for single medium, wedge and immersion paths, multi-mode views, point-spread function view, performance meter, WebGPU path with a Worker fallback.
- **Gate:** a point scatterer is imaged within one pixel of its true position. Results agree with the open-source arim library on the same inputs (see section 8). A 64-element TFM at a moderate image size finishes in a few seconds on a mid-range phone; measure it and record the number in the validation report.
- **Progress (2026-12-12):** delivered the forward model, TFM in contact, through a wedge and through water, the full-skip view, spot size at −6 dB and the cost meter. Position gates pass; 64 elements and 200 × 200 pixels take 1.8 s on the development PC. **Not done:** the arim cross-check, half-skip and mode-converted views, WebGPU, and the timing on a real phone.

### Phase 5: planner and reports

- **Deliver:** a scan-plan tool (probe position, index offset, skip distance, coverage of root, fill and cap zones), a technique sheet, and PDF and PNG export with the model assumptions printed on the page.
- **Gate:** exported reports contain the inputs, the outputs, the model limits, and the "planning aid only" statement.

### Phase 6: learning mode

- **Deliver:** guided labs (find the critical angle, locate a flaw from a TOFD image, fix a bad focal law), a quiz bank written from scratch, exam-style questions for Level 2 topics, a challenge mode with hidden flaws, and progress saved on the device.
- **Gate:** every lab has a stated learning goal and an automatic check of the user's answer. No text or image is copied from copyrighted courses or standards.

### Phase 7: real data and advanced physics

- **Deliver:** import of CSV A-scans and simple FMC files for side-by-side comparison, revolution geometries (shafts, axles, bolts, studs, rails), the rest of the component catalogue in section 3.8, curved surfaces (pipe OD and ID), anisotropic and coarse-grain approximations, mode conversion, optional 2D wave propagation for teaching (a small finite-difference solver in a Worker).
- **Gate:** each new model has a validation case and a stated limit.

### Phase 8: launch and community

- **Deliver:** public repository, contribution guide, issue templates, demo videos, translations, a short manual in each language, a changelog and a roadmap board.
- **Gate:** a first-time user can reach a working S-scan in under five minutes without help.

## 5. Library of probes, wedges and beam types

The library is the feature that makes the tool useful on day one: an inspector picks the real probe and wedge from the instrument case, and the simulator already knows their geometry. Treat it as data, not code.

**Scale and honesty.** Nobody can promise "every probe on the market". One manufacturer states more than 4,000 transducer types across contact, dual element, shear wave, delay line and immersion, and another lists over 600 phased array probe options. The plan is therefore four layers, so that every inspector can simulate any probe even when its exact model is missing:

1. **Generic parametric builders.** Any probe is definable from its numbers (frequency, bandwidth, element count, pitch, width, elevation, curvature, focus). This covers the long tail.
2. **Seeded manufacturer series.** Start with the main series of the largest makers, entered from their public datasheets. Grow it steadily.
3. **Community contributions.** One file per product, validated by a schema and a plausibility script, reviewed by pull request.
4. **Import.** CSV import so a user can paste a datasheet table, and a visible "missing a probe?" button that opens a pre-filled contribution form.

Track progress in a COVERAGE.md table: manufacturer, series, probes entered, wedges entered, last checked.

### Legal rules for the data

- Enter parameters only (frequency, pitch, dimensions, angles). Never copy catalogue text, photographs, drawings or logos.
- Every record carries a source link and a date checked. Show both in the UI.
- Use manufacturer names only to identify a product. Put "not affiliated with or endorsed by any manufacturer" in the footer and the README.
- Do not scrape sites whose terms forbid it. Do not reverse engineer proprietary file formats.
- Invite manufacturers to submit official data, and mark such records as manufacturer-supplied.
- Standards (ISO, EN, ASME) are paywalled: cite them, never paste their text.

### Manufacturers to cover, in this order

Check each one's current catalogue before entering anything.

| Priority | Manufacturer | Start with |
|---|---|---|
| 1 | Evident (Olympus) | Weld series A31 and A32, A00 to A27 wedge cases, SA-series wedges, conventional angle beam, delay line, dual, immersion |
| 2 | Waygate Technologies (Krautkämer) | General, weld, corrosion phased array probes; MSWS wedges; conventional angle, dual and immersion probes |
| 3 | Eddyfi Technologies and Zetec | G1, G2, G3 casings, dual matrix array, optimised solid wedges, high-temperature probes |
| 4 | Sonatest, Imasonic, Vermon, Sonaxis, Karl Deutsch | Public datasheet ranges |
| 5 | SIUI (China) and other regional makers (Russia, Japan, India, Turkey, Korea) | Contributed by local users: this is where a free tool helps most |

### Probe taxonomy the schema must express

| Family | Variants | Parameters that matter |
|---|---|---|
| Single element contact | Straight beam, protected face, thin wear plate | Frequency, diameter or size, bandwidth, damping |
| Delay line | Replaceable delay, shaped or lensed delay, high-temperature delay | Delay material, delay length, lens radius |
| Dual element (TR) | Corrosion and thickness probes | Roof (squint) angle, focal depth, element size, delay |
| Angle beam | 45, 60, 70 degree shear, longitudinal angle, creeping and head wave, 30-70-70 technique | Wedge angle, wave mode, index point, crystal size |
| Immersion | Flat, spherical focus, cylindrical focus | Focal length in water, focal zone, diameter |
| TOFD pairs | Matched pair on wedges | Angle, frequency, element size, bandwidth |
| Phased array linear | External wedge, integrated wedge, weld series, near-wall | Frequency, elements, pitch, width, elevation, case code |
| Phased array shaped | Curved (convex, concave), elevation-curved, flexible | Radius, elevation focus |
| Phased array special | Annular, 2D matrix, dual linear, dual matrix, ring, HTHA and TFM-optimised | Element layout in x and y, gap, kerf |
| Other | EMAT, couplant-free, rolling wheel, guided-wave rings | Modes, bandwidth, lift-off |

### Wedge taxonomy

- Angle wedges for shear or longitudinal waves, normal, skewed and side-mounted.
- Contoured wedges that match a pipe outside diameter for circumferential welds.
- Wedges with irrigation, holes and carbide pins options. Record the option, because it changes the footprint.
- Passive-axis focusing wedges, high-temperature wedges, near-wall wedges.
- Fixed-angle TOFD wedges and dual-angle wedges.
- Immersion shoes and water columns.

A wedge record holds: material and velocities, wedge angle, refracted angle in a stated reference material, exit point offset, first-element height, dimensions, skew, curvature, temperature limit, and the probe case code it fits.

**Part numbers are decodable.** Add a part-number decoder per manufacturer. One published phased array scheme encodes frequency, array type (linear, curved, annular, 2D), active aperture and elevation in the name, and its wedges use a wedge type code and a probe mounting code. A user who types a part number from the label should get the full record, or a decoded generic probe when the exact one is missing.

Example record shapes (values from public datasheets; every field below must carry a source):

```json
{
  "id": "evident-5L64-A32",
  "kind": "pa-linear",
  "manufacturer": "Evident",
  "frequency_mhz": 5.0,
  "elements": 64,
  "pitch_mm": 0.50,
  "active_aperture_mm": 32.0,
  "elevation_mm": 10.0,
  "case": "A32",
  "element_width_mm": null,
  "bandwidth_pct": null,
  "source": "https://ims.evidentscientific.com/en/products/phased-array/weld-series-probes",
  "checked": "2026-12-10",
  "status": "seed"
}
```

```json
{
  "id": "evident-SA32-N55S",
  "kind": "wedge",
  "fits_case": "A32",
  "mode": "shear",
  "refracted_angle_deg": 55,
  "reference_material": "steel",
  "scan": "normal",
  "wedge_angle_deg": null,
  "exit_point_mm": null,
  "first_element_height_mm": null,
  "source": "https://ims.evidentscientific.com/de/products/q7200321/q7200321",
  "status": "needs-geometry"
}
```

A field set to null means "not yet entered from a datasheet". Never guess a value. The UI shows such records with a warning and lets the user type the missing number.

### Validation script (runs in CI)

- Schema check for every file.
- Plausibility: active aperture is close to (elements − 1) × pitch plus one element width. Pitch is below one wavelength at the centre frequency in the wedge material. Frequency, pitch and angle fall in sane ranges.
- Every wedge points to an existing probe case. Every record has a source URL and a date.
- Duplicate detection by manufacturer and part number.

### Library user interface

- Filter by manufacturer, family, frequency, element count, pitch, and case.
- A "compatible wedges" list that appears when a probe is chosen.
- A "generic equivalent" button that swaps a branded probe for the same specification, so a procedure written for one brand can be simulated with another.
- A custom probe builder with live near-field, beam spread and grating-lobe feedback.
- Favourites and "my instrument case" saved on the device, exportable as a file.

### 5.1 Beam types the engine must represent

The "beam" is a property of the wave mode, the probe and the focal law. The engine's beam object holds all three, so every row below is a configuration of the same model and not a separate hack.

| Beam or wave type | Where it is used | Phase |
|---|---|---|
| Longitudinal, normal incidence | Thickness, lamination, straight beam flaw detection | 1 |
| Shear (SV), refracted angle beam: 45, 60, 70 degrees and any angle | Weld and pipe inspection | 1 |
| Longitudinal angle beam, dual-angle 30-70-70 technique | ID-connected cracking in coarse or cast material | 3 |
| Dual-element focused beam with roof angle | Corrosion mapping, thin wall | 1 |
| Immersion beams: flat, spherically focused, cylindrically focused | Automated scanning, bar, plate, composites | 1 |
| Pulse-echo, pitch-catch, tandem, through-transmission | Weld volume, plate, composite | 2 to 3 |
| TOFD diffracted waves and lateral wave | Weld flaw detection and sizing | 2 |
| Phased array: linear scan, sectorial scan, steering, true-depth, half-path and projection focusing | Weld and corrosion inspection | 3 |
| Dynamic depth focusing, apodization, sub-aperture firing | Better resolution through the depth range | 3 |
| 2D matrix beams, steering in two planes, skew | Complex geometry, nozzle welds | 7 |
| Annular array beams | Variable-depth focusing for disks and forgings | 7 |
| FMC with TFM, multi-mode TFM, plane-wave imaging | High-resolution imaging of flaws | 4 |
| Creeping and head waves | Near-surface flaws, surface-breaking cracks | 7 |
| Rayleigh (surface) waves | Surface crack detection | 7 |
| Lamb and guided waves in plates and pipes (long-range testing) | Large-area screening | 7 |
| SH waves and EMAT-generated beams | Couplant-free testing, high temperature | 7 |

Each beam type needs: a model with a stated limit, a Theory panel, one validation case, and a preset in the library so the user can load it in two clicks.

## 6. Interface for inspectors worldwide

Design for a technician on a mid-range phone in a workshop first, then scale up to a laptop and a classroom projector. If it works with one thumb and a weak signal, it works everywhere.

### Layout

- Four workspaces on one bar: UT, TOFD, PAUT, TFM. Each shares the same part, material and probe library.
- Left: setup (part, probe, wedge, focal law). Centre: the images (A-scan, S-scan, D-scan, TFM, beam field map). Right: results and the Theory panel. On a phone these become bottom sheets.
- Every control shows its unit, its limits and a one-line help text. Tooltips explain jargon in plain words.
- Instant feedback: moving a slider updates the beam drawing at once, using a fast low-resolution preview, then refines when the user stops.
- Undo and redo for every change, and a "reset to defaults" per panel.

### Inspector habits to respect

- Controls and names follow the vocabulary of real instruments: gain in dB, range, velocity, wedge delay, zero offset, gates A, B, I, reference and angle gain, TCG.
- Colour palettes familiar from instruments (amplitude palettes, grey scale for TOFD, rainbow for S-scan), plus colour-blind safe ones.
- Units switch between mm and inch everywhere, including inputs typed by hand.
- A "compare" mode: two setups side by side, for example two focal laws or two PCS values.

### Languages

- Ship English, Arabic (right to left), French, Spanish, Portuguese, Russian, Chinese and Turkish first, with a simple file per language so volunteers can add more.
- Technical terms keep their English form in brackets, because inspectors read English procedures and standards.
- Numbers and decimal separators follow the user's locale.

### Low-bandwidth and low-power use

- First load under 1 MB for the shell, with the heavy modules (TFM kernels, library, lessons) loaded when first used.
- Installable on a phone home screen. After install it needs no network at all.
- No web fonts, no analytics, no third-party scripts. Fewer bytes, more privacy, nothing to block.
- A "battery saver" setting that lowers frame rate and image resolution.

### Saving and sharing

- Setups save to the device and export as a small .json file that another user can open. A link with the setup in its address lets a trainer share an exact case.
- Exports: PNG, PDF report, CSV of A-scans and delay laws. Delay laws export in a plain table so a user can compare them with an instrument.
- Every export prints the model name, its limits and the statement that the tool is a planning and training aid.

### Trust and safety wording

- A short "what this simulates and what it ignores" panel in each workspace.
- Never show a pass or fail verdict on a real component. Show physics, not acceptance decisions.
- A visible version number and a link to the validation page.

## 7. Validation: how to earn an inspector's trust

A simulator that looks right but is wrong is worse than none. Validation is a feature, with its own public page, and it runs in CI on every change.

### Three levels of evidence

1. **Closed-form checks.** Hand-checkable maths: critical angles, near field, time of flight, TOFD depth, grating-lobe angles. Tolerances are tight and written next to each test.
2. **Cross-checks against independent software.** Run the same inputs through a trusted open-source code and compare. For TFM use arim. For fluid-coupled beam fields generate reference arrays offline with k-Wave (LGPL v3 licence, so commit the numbers it produces, not its code).
3. **Comparison with measurements.** Compare against published experiments and, later, real data donated by inspectors, with the donor's permission and no client information in it.

| Model | Check | Reference | Pass condition |
|---|---|---|---|
| Snell and critical angles | Closed form | Any UT textbook | Within 0.01 degree |
| Near field and beam spread | Closed form | Textbook formulas | Within 1 percent |
| Focal law delays | Independent brute-force search of the fastest path | Self-check | Within 1 ns |
| Grating lobes | Predicted angle from the formula | Array theory | Within 0.5 degree |
| Beam field map | Offline reference field in water | k-Wave | Peak position and −6 dB width within a stated percentage |
| TOFD depth | Closed form from arrival time | Geometry | Within one display sample |
| FMC data | Same scatterer set in both codes | arim | Echo times within one sample |
| TFM image | Same data, same pixels | arim | Peak position within one pixel; amplitude within a stated dB |
| Published cases | Reproduce a figure from an open-access paper | e-Journal of NDT papers (open access, CC-BY) | Overlay plot with the numbers shown |

### Rules

- Tolerances are decided before the test is written, never loosened afterwards to make it pass.
- The Validation page shows every case, its status, the date, and the git commit. Nothing is hidden.
- Each model page lists what it does not capture (for example: no grain scattering, flat surfaces only, no mode conversion at the back wall, 2D only).
- A "Report a mismatch" button saves the current setup as a file and opens a pre-filled issue. When a Level 3 inspector says "my instrument shows something different", that setup becomes a new test.
- Recruit a small group of experienced inspectors and trainers as testers before the public launch. Their disagreement is the most valuable data the project will get.

## 8. Resources Claude Code should use

Three rules before the lists.

1. **Licence first.** MIT and Apache code may be ported with the notice kept. LGPL and GPL code must not be copied into the app. For those, learn the algorithm from the paper and write your own code.
2. **Study commercial tools, never copy them.** Use them to build a feature checklist. Do not copy their interface, names, icons, documentation text or file formats. Use your own names.
3. **Facts yes, expression no.** A velocity, a pitch or a formula is a fact and can be used with a citation. A paragraph, a figure or a table layout from a website, manual or standard is someone's work and must not be pasted in.

### 8.1 Commercial simulators and design tools (feature reference)

| Tool | What it does | Use it for |
|---|---|---|
| BeamTool (Eclipse Scientific) | Designs ultrasonic inspection plans, simulates inspections and generates technique reports. Version 11 adds focal quality and point spread function simulation for FMC/TFM and phased array beamsets | Feature checklist: beam coverage, beam spread at a chosen dB drop, near-field check, PCS solver for conventional pairs, technique report |
| CIVA (EXTENDE) | Beam computation, sensitivity coverage and inspection simulation, with pulse-echo, tandem and TOFD, and semi-analytical or finite element models. A CIVA Education edition covers beams with mode conversion and several skips | What a full-physics tool offers, and what to leave for later |
| NDT SetupBuilder (Evident) | PC software to create an inspection setup and visualise beam simulations that imports into the maker's own instruments | Setup workflow, probe-set and group grids |
| UltraVision (Zetec) | Acquisition and analysis software, compared with CIVA in a public US NRC report on beam models | Reading the comparison for validation ideas |

SIUI's SUPOR phased array and TOFD flaw detector comes with PC software called SuporUP and a welding simulation function, according to a distributor listing. Study its feature set, especially the scan setup wizard and the welding simulation. Read SIUI's own manual before relying on any detail, and do not copy its interface.

### 8.2 Open-source code and data

| Resource | Licence | Use it for |
|---|---|---|
| arim (University of Bristol group): Python library for modelling and imaging in ultrasonic testing, with a 2D forward model and multi-view TFM. It ships example scripts and has online documentation | MIT | The main cross-check for FMC and TFM. Port ideas and test cases with attribution |
| k-Wave: time-domain acoustic simulation (MATLAB and C++), with k-Wave-python | LGPL v3 for k-Wave, GPL-3.0 for the Python port | Offline reference fields for fluid-coupled beams. Do not copy its code into the app |
| SimNDT: 2D elastodynamic finite integration solver in Python and OpenCL | Check the repository | A model for the optional teaching wave-propagation view in Phase 7 |
| Browser stack: TypeScript, Vite, Vitest, Playwright, plus a small canvas chart library and a PDF library | Check each | The app itself. Pick libraries with small bundles and permissive licences |

### 8.3 Papers to implement from

| Topic | Paper |
|---|---|
| Array review | Drinkwater and Wilcox, "Ultrasonic arrays for non-destructive evaluation: a review", NDT&E International, 2006 (find the exact citation and link before use) |
| FMC and TFM | Holmes, Drinkwater, Wilcox, "Post-processing of the full matrix of ultrasonic transmit-receive array data for non-destructive evaluation", NDT&E International 38(8), 2005 |
| Multi-mode TFM | Zhang, Drinkwater, Wilcox, Hunter, "Defect detection using ultrasonic arrays: the multi-mode total focusing method", NDT&E International 43(2), 2010 |
| Forward model and arim | Budyn, Bevan, Zhang, Croxford, Wilcox, "A model for multiview ultrasonic array inspection of small two-dimensional defects", IEEE TUFFC, 2019 (the citation arim asks for) |
| PAUT probe model validation | Lei, Wirdelius, Rosell, work on validating a phased array probe model against experiments, Chalmers thesis, open access |
| Beam model comparison | US NRC report ML19010A072 comparing CIVA and UltraVision beam models |
| Practical modelling | Open-access papers in the e-Journal of Nondestructive Testing (Ginzel and others), for example CIVA modelling of a calibration block under a CC-BY licence |

Claude Code must open each paper, read it, and write the equations in its own words in the Theory panel, with the citation.

### 8.4 Standards to follow (buy or borrow; never paste)

The simulator should use the terms and parameters of these documents. Cite them by number and edition. Check each number and edition before citing.

| Area | Documents |
|---|---|
| General UT | ISO 16810 (general principles), ISO 16811 (sensitivity and range setting) |
| Weld UT | ISO 17640 (techniques), ISO 11666 (acceptance levels) |
| PAUT | ISO 13588 (welds), ISO 19285 (acceptance levels), ISO 18563 (equipment, parts 1 to 3) |
| TOFD | EN ISO 10863 (welds) and ISO 16828:2025 (general principles, second edition) |
| FMC and TFM | ISO 23865 (verify the number and title before citing) |
| US codes | ASME Boiler and Pressure Vessel Code Section V, Article 4 and its PAUT and TOFD appendices |

### 8.5 Learning material to cross-check the physics

- NDE-Ed.org (Iowa State University Center for NDE): free, readable physics and technique pages. It is copyrighted, so read it to check your understanding and write your own words.
- Evident's online phased array tutorial: transducers, wedges, focal laws, scan types. Same rule: learn from it, do not copy.
- The US NRC NDE technology and codes student manual, chapter 8 on ultrasonic examination, a public government document.
- Textbooks: Krautkrämer, "Ultrasonic Testing of Materials"; Schmerr, "Fundamentals of Ultrasonic Nondestructive Evaluation"; Olympus NDT, "Introduction to Phased Array Ultrasonic Technology Applications".

### 8.6 Browser technology notes

- WebGPU is supported in Chrome and Edge (version 113 and later on desktop), Firefox 141 and later on Windows, and Safari 26. Android support needs Chrome 121 or later on Android 12 or later with Qualcomm or ARM graphics, and Linux and older devices are still catching up. So keep a WebGL2 or Worker and WASM fallback for every GPU path.
- Test on a low-end Android phone, not only on a developer laptop. That device is the real user.

## 9. Open source, distribution and sustainability

The goal is a tool that stays free and stays alive after the first release. That depends on licence, distribution, community and a near-zero running cost.

### Licence and ownership

- Code: Apache-2.0 (permissive, with a patent grant). MIT is also acceptable. Do not use GPL, because manufacturers and training companies must be free to embed or adapt the tool.
- Data (library records, lessons, validation cases): CC BY 4.0, with the source link kept on each record.
- Contributors sign off their commits (DCO) to confirm they have the right to contribute. No code or text may be pasted from commercial tools, manuals, standards or copyrighted courses.
- Choose the product name last, after checking trademarks and domain names. "UltraSim NDT" is a working title.

### Distribution

- Host the static site on a free service (GitHub Pages or Cloudflare Pages) and mirror the repository on a second host.
- Publish a release zip of the whole site. A user with poor internet can receive it by USB stick or a messaging app and open it from the file system or a local server.
- **Progress (2026-12-13):** one-file version for opening from disk delivered (`release/UltraSim-NDT.html`). Public hosting is open.
- Installable PWA for phones and laptops. No app store account is needed.
- Versioned releases (semantic versioning) with a public changelog, and a stable link to every old version so a procedure can be reproduced later.

### Community

- A clear README with a one-minute demo, a screenshot of each method, and a "how to contribute a probe" section.
- Issue templates: mismatch report, missing probe or wedge, geometry request, translation, feature idea.
- Labels such as "good first issue" and "needs physics review". A physics change needs a test and a citation before it merges.
- Start with a small group of Level 2 and Level 3 inspectors, trainers and university labs as reviewers. Ask local NDT societies and training centres to test and share the tool.
- Short video tutorials in several languages, hosted on a free platform, one per method.

### Keeping it free

- No ads, no accounts, no tracking. Nothing leaves the user's device.
- Running cost is close to zero because the site is static.
- Funding options: donations, grants from NDT societies or foundations, and sponsored support from training centres that want features. None of these may lock features behind a payment.
- Optional paid services that do not touch the free core: custom probe libraries for a company, training courses built on the tool, hosting for an institution.

### Responsibility

- State clearly in the README, the footer and every export that results are simulations for planning and training, and are not a substitute for qualified procedures, calibration on real blocks, or the judgement of a certified inspector.
- Never output an accept or reject decision on a real component.
- Keep a public list of known limitations and update it with each release.

## 10. Kickoff prompt and working rules for Claude Code

Save this whole document in the repository as ROADMAP.md. Then paste the prompt below as the first message. Put the working rules in CLAUDE.md so they apply to every session.

### Kickoff prompt

```
Read ROADMAP.md fully before doing anything.

Project: a free, open-source, browser-based ultrasonic NDT simulator covering UT, PAUT, TOFD and TFM, with a library of probes, wedges, beam types, weld types and component geometries, for inspectors worldwide who cannot afford commercial simulators.

The code already exists in this repository. Your first job is an audit, not new features:
1. Read every file. Write AUDIT.md: what exists, what works, what is physically wrong, what is duplicated, what should be kept.
2. Add tests for the existing physics (Snell, critical angles, near field, time of flight) using the hand-checkable numbers in section 4, Phase 1.
3. Propose the refactor into the module layout in section 2 and wait for my approval before moving files.

Then work through the phases in section 4 in order. Do not start a phase until the previous gate passes in CI.

Rules:
- Physics first. Every model has a Theory panel, a citation and a validation case. Never invent a number: if a datasheet value is missing, store null and show a warning.
- Keep the physics core free of DOM code so it runs in Node and in Web Workers.
- Licence: Apache-2.0 for code, CC BY 4.0 for data. Never paste text, images or code from commercial tools, manuals, standards or copyrighted sites. Facts with a source link are fine.
- Libraries and papers in section 8: open each source and read it before you implement from it. If a licence is LGPL or GPL, do not copy code.
- Free to run: static files, no tracking, works offline, fast on a low-end Android phone.
- Work in small commits. After each phase: run all tests, update CHANGELOG.md, update COVERAGE.md for the library, and send me a short summary with screenshots and the gate results.
- Ask me before making a decision that is hard to undo (licence, name, hosting, big dependency, deleting existing work). Otherwise decide, and record the decision in DECISIONS.md with the reason.
- When something in the roadmap is wrong or unclear, say so and propose a fix instead of working around it.
```

### CLAUDE.md (standing rules)

See CLAUDE.md in the repository root.

### Order of the first week

1. Audit and tests (Phase 0).
2. Library schema and generic probe and wedge builders, with five seeded records (Phase 1 start).
3. Snell and wedge calculator, beam plot, A-scan (Phase 1).
4. Plate and block geometries with V1 and V2 blocks (Phase 1).
5. Review with the user, then start TOFD (Phase 2).
