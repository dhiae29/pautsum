# Decisions for the rebuild

Sensible defaults chosen without asking. Earlier decisions for the old version are in [../legacy/DECISIONS.md](../legacy/DECISIONS.md). Say so if you want one changed.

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
| 22 | Design 1 is the main screen, with typing on the drawing from 2 and the tablet layout from 3 | Approved by the owner on 2026-12-14 | - |
| 23 | Unit, theme, language and panel places are stored per person, not in the project | Undo and links must not change how someone else's screen looks | Unit in the project |
| 24 | Project file version 1 holds only a plate with a single-V weld. Later parts raise the version and old files are converted | No empty fields that nothing reads | All fields from the start |
| 25 | Links are packed with the browser's own compression, 2 MB at most when unpacked | No extra library; a small link cannot fill the memory | fflate |
| 26 | A comma is always a decimal sign. `1,234.5` is refused, not guessed | A wrong guess is wrong by 1000 | Guess from the place of the comma |
| 27 | The panel library (dockview, MIT) sells its keyboard functions. We use the free part, and our own commands move between panels and change their width | No cost, no licence question | Buy it |
| 28 | The right-to-left layout can be tested with `?lng=ar`, with English words. French and Arabic go live after an inspector has read them | A wrong technical word is worse than none | Machine translation |
| 29 | The plate drawing shows cap and root as smooth arcs. Only their height is a parameter | Their true shape is not known | - |
| 30 | Own DXF reader (about 200 lines) | dxf-parser was last changed in 2021. We need only lines, arcs, circles and flat polylines, and a clear refusal for the rest | dxf-parser |
| 31 | A pipe is always drawn with its outside up. Choosing the scanned side comes with the probe place in phase 5 | The side belongs to the probe, not to the part | A field of the pipe |
| 32 | The project holds full copies of its material, probe and wedge | A file or link is complete without a library, and a later change in the library changes no old plan | Store only the name |
| 33 | Project file version 2. Version 1 files are converted when opened | Nothing is lost | - |
| 34 | After another component or weld type is chosen, only numbers that mean the same are kept: thickness, width, outside diameter, branch, cap, root bead, hi-lo, HAZ, legs | 30° is a V, not a U | Keep every number with the same name |
| 35 | Records are edited in the Properties panel of the project, then kept with "Keep in my library" | One editor, not two | Editor inside the library window |
| 36 | A number typed into a record that has a source is marked "typed by you" | It is not from that source any more | - |
| 37 | Example probes and wedges are our own and say "Example, not a real product" | Beginners need complete records, and almost no public record is complete | - |
| 38 | Material loss = L1 · f + L4 · f⁴ in dB/m, f in MHz | Form of the open data of Ono 2020. It differs more than ten times between steels, so it is empty unless measured | One number per material |
| 39 | Where two pages of a catalog disagree, the number is left empty with a note | Never guess | Take the newest |
| 40 | Text cells in CSV files that start like a formula get an apostrophe, and lose it again when read | Excel would run them | - |
| 41 | First values of components and welds are ours, for a first drawing. They are not from a standard | The user types the real ones | - |
| 42 | Project file version 3: a list of 1 to 8 groups, each with its own probe and wedge. Files of versions 1 and 2 are converted | Two sides need two probes | One probe for all groups |
| 43 | The distance goes from the weld centre to the front of the wedge. When the size of the wedge is not known, it goes to the exit point | An inspector can measure it with a ruler | Exit point always |
| 44 | Element 1 is the lowest one, at the back of the wedge | Common, and the wedge records say from where they measure | - |
| 45 | A point is covered when it lies between two neighbour beams that are closer together than one beam is wide. Nothing outside the outer beams counts. Single beams and tandem pairs do not count | Careful, and can be checked by hand. The real field comes in phase 6 | Every point near a beam |
| 46 | The angle on the fusion faces is shown as best, worst, and the part within a limit that the user types. It starts at 10° | There is no public number that fits every job | A fixed limit |
| 47 | Only walls give the warning about a changed wave, when less than half of the energy stays the same wave | Cap and root turn the beam anyway | - |
| 48 | A grating lobe gives a warning above -15 dB, worked out for one frequency | A short pulse makes lobes weaker than that, so the warning comes early, not late | - |
| 49 | Six templates, with our own values and the example probes | A first plan in two clicks. They are not from a standard, and the window says so | Start from empty |
| 50 | The 3D view uses three alone, without react-three-fiber. It loads when it is opened and draws only while it can be seen | One library less; drawing the hidden view made dragging slow | react-three-fiber |
| 51 | Coverage runs in a worker. Beams are worked out on the main thread | Beams take 2 ms for eight groups, coverage 60 ms | Both in the worker |
| 52 | The report is the print page of the browser. It saves PDF by itself | No PDF library, and the text can be searched | jsPDF |
| 53 | Delay tables are a plain CSV: beam, angle, element, delay in ns | Set-up files of instruments are under licence (decision 13) | - |
| 54 | Signals run in a worker, not on the GPU | The first group takes 3 s, a changed flaw about 1 s. The GPU comes with TFM in phase 7, where it is needed | GPU now |
| 55 | Only echoes that stay the same wave on all legs. Waves that change (L to T) are not shown, and the page says so | The formula for changed tip echoes rests on one correction of our own (PHYSICS.md 6.3). It passes its tests, but a wrong echo is worse than a missing one | Show them with a warning |
| 56 | Height of the lateral wave from the formula of Lamb's problem, checked with our full-wave solver | Better than the plan: no number had to be tuned | One number tuned to the solver |
| 57 | The tip formula has its phase corrected by 88° | It must join the edge of a flat face without a jump. Case S11 tests it | - |
| 58 | Shear speed and density of the wedge are those of a common wedge plastic when they are not known. The bandwidth is 60 % when it is not known. The page names each filled-in value | No maker prints them. Without them there would be no signals at all | No signals |
| 59 | Gain 0 puts a side-drilled hole at 80 % of the screen. The user chooses its diameter and its sound path: 3 mm and 40 mm to start | Like setting up on a block | Free gain without meaning |
| 60 | For TOFD and pitch-catch the reference hole lies where the beams cross. For tandem it is what one of its probes hears alone | A pair has no echo at a free path | - |
| 61 | TCG adds at most 40 dB | Behind that there is only noise | No limit |
| 62 | Grain noise is made by chance numbers that are always the same. The user types how far it lies under the reference | Two pictures of the same plan must be equal | New noise each time |
| 63 | A probe that is turned sideways (skew), and curved or annular arrays, give beams but no signals | The field model works in the plane of the drawing | A wrong picture |
| 64 | Along the weld, the height of a flaw is worked out for the middle frequency only | Twenty times quicker. Length by 6 dB drop stays within 1 mm | All frequencies |
| 65 | 6 dB drop: the ends are the last places that are still over half of the highest echo, going out from it until the echo falls under a quarter | Waves on top of the echo do not cut the flaw in two, and another flaw further along is not counted with it | First place under half; last place in the whole scan |
| 66 | Coverage keeps the rule of decision 45 | The rule can be checked by hand. The real sound of a beam can be shown on the drawing | Coverage from the field |
| 67 | At most 12 flaws and 1000 steps along the weld | Time and memory | No limit |
| 68 | The echo colours are the same in both themes | An inspector learns them once | Two sets |
| 69 | When a project was also changed in another tab, the second version is kept as a project of its own, with the same name | No change is lost, and nobody has to choose at once | Last one wins; locking the second tab |
| 70 | When a worker crashes, the page says so, and the next change starts a new worker | One mistake must not stop a view until the page is loaded again | Try the same job again |
| 71 | TFM is a group kind of its own, with a frame, a pixel size and one path set. Project files go to version 5; old files are read and get the grid limit of 2 dB | A TFM set-up is planned like a group, beside UT and PAUT groups | A separate page, as in the old version |
| 72 | 80 % of a TFM picture is the peak of the reference hole alone (Signals, its diameter), at the place where this path set sees it best, the whole hole at least 1 mm inside the metal. The picture is kept at 0 dB and the group gain is added on screen | Same idea as the 80 % of UT (decision 59), with one number for every path set | 80 % at the highest pixel of each picture; a hole at a fixed depth |
| 73 | TFM shows echoes that change wave on the way (for example L-T). Decision 55 still hides them in UT and PAUT | The path set names the change, so the user asked for it. The formula of decision 55 passes its tests | Hide them in TFM too |
| 74 | Element data hold half the matrix (i ≤ j), 8 samples a period, with the carrier taken out. Walls give echoes only near their mirror places and corners | Same sum at half the memory. The full wall echo of 64 x 64 pairs took 35 s; this takes about 6 s | Full matrix; all of every wall |
| 75 | Sensitivity, path set table, point spread and spot size are worked out on the processor, at the centre frequency, with plane waves. Holes use their first echo only, and each element only its first arrival | ARCHITECTURE says GPU. On the processor these take 4 s, which is enough. At one frequency a later echo or ray would add or cancel by chance; the picture keeps them apart in time | On the GPU; over the whole band |
| 76 | The flat target of the sensitivity map is 3 mm high | A common size for lack of fusion in planning. The user picks its angle | User enters the height |
| 77 | Grid check: the worst loss in dB when the target lies anywhere between pixel middles (8 x 8 shifts), at the 5 places with the smallest spot | That is where the loss is largest | One place only |
| 78 | Any GPU the browser gives is used, also one it makes in software. Each picture also sums two rows on the processor and shows how far they differ | Without the check a broken GPU sum looks like an empty part. A software GPU is slower than workers, but still right | GPU only when it is real hardware |
| 79 | No grain noise in TFM pictures | The noise model of phase 6 is per A-scan. A model per element pair is for later | Add the A-scan noise to each pair |
| 80 | A new TFM group starts at 0.2 mm pixels | 0.1 mm over a 76 x 23 mm frame takes 4 times longer, for a grid loss under 0.5 dB at 5 MHz | 0.1 mm |
| 81 | Coverage does not count TFM groups. The step names the sensitivity map instead | A TFM picture has no beams, so the rule of decision 45 does not apply | A coverage rule of its own for TFM |
| 82 | S23 calibration: the speed from the elastic constants in the paper (6199 m/s), the block thickness and the time offset from the back wall echo over all element pairs. The recording is kept in the repository with its licence note | The paper gives no thickness and no offset; the file's 6400 m/s puts the hole 0.9 mm too deep. Using the hole itself to calibrate would prove nothing. CC BY 4.0 allows a copy with credit | Fit speed, thickness and offset together (they trade off over this aperture); download the file in each test run |
| 83 | Full-wave grid: 4th order inside (Levander 1988), 2nd order on faces and between media, dt = 0.5 h/cL, edges CPML 10 cells | Flat faces need more points per wave than 2nd order inside alone: with 24 points, R_LS at 60 deg was 0.011 off. At 30 points every W05 case is within 0.01 | 2nd order everywhere, 40 points per wave |
| 84 | The probe is a push on the surface cells under its footprint, delayed along the beam, not a wedge in the grid | A wedge in the grid adds cells and a second wave speed; the push gives the same beam angle (Snell) and the same L and T waves in the metal (test: 57.7 deg against 58 deg planned) | Model the wedge when wedge echoes matter |
| 85 | Flaws are empty cells: holes and pores as discs, faces and cracks as a slot one cell wide. Faces use the image method with averaged coefficients (Mittet 2002) | Metal next to an empty cell reflects like a free surface, so no special case per flaw type | Finer grid at tips when tip echoes are compared |
| 86 | Without a GPU the area is smaller (preview 30 x 25 mm, exact 50 x 30 mm) and the page says so. A software GPU is checked on a piece, never used for the run | A software GPU is slower than the processor; the check still shows a broken GPU sum | Use it when browsers give a real GPU |
| 87 | Accept that the preview does not reach 30 pictures per second on this computer. Phase 8 is closed with the miss written in PLAN, VALIDATION and CHANGELOG | The processor does about 10 M cell updates per second. Speed needs a GPU to measure, and the owner chose to go on | Measure on a real GPU; or cut the cost (2nd order inside, smaller preview area) |
| 88 | French and Arabic texts are left out of this release. The app stays English, with the Arabic right-to-left layout tested by `?lng=ar` | No inspector has read the French or Arabic texts, and the spec says they go live only after that review | Translate and have an inspector read them, then add the files to `i18n/` |
| 89 | Release speed: the library window and the dock load on first use, and the default layout moves out of the dock file. Lighthouse is run with `npx lighthouse@13.9.0`, not kept as a dependency | The phone load was 80 to 88 on mobile performance; the lazy parts are not needed on a phone. A dev dependency only for a measurement adds audit noise | Add Lighthouse to the checks if it is run often |
| 90 | Checklists, guided lessons, the help pages and the landing page are not built in this pass. Phase 9 closes on its four done-when checks | Each is a large piece of text and screen work. Their spec lines are MVP 9 but the done-when list does not name them | Build them as their own step, after the owner decides on the order |
| 92 | Guided lessons reuse the physics functions that have golden tests. Two new formulas, leg length and skip spacing, have their own tests. Each lesson names its model level. Lesson inputs are in SI, shown in mm or inch | A lesson must show the same numbers as the planner. Reusing the tested functions keeps them the same | More lessons when the owner asks for them |
| 93 | The public page is the same app at `?about`. It starts no project and no workers, uses only the texts in the translation file, and has no outside links | One deployable app, no second build to keep in step. Hosting, the site name and going public stay the owner's decisions | Separate landing site when hosting is chosen |
| 94 | The app is hosted on GitHub Pages at https://dhiae29.github.io/pautsum/. Workflow `pages.yml` deploys `apps/web/dist` from `main`, and runs only while the repository variable `PAGES_ENABLED` is `true`. The build adds `404.html` (a copy of `index.html`) and `.nojekyll` | Pages needs no server and serves the same build as the offline app. The variable keeps the deploy off until the owner turns it on | A private repository (needs a paid plan for Pages); another host. Rollback: set `PAGES_ENABLED` to anything but `true`, or revert the commit on `main` |
| 95 | The public page says the app sends nothing to any server and tracks nothing, and that GitHub, as the site host, keeps its own access logs. Licence stays Apache-2.0 and the site name stays UltraSim NDT | The old line "nothing is sent and nothing is tracked" left out the host logs. The owner confirmed the licence and the name | Keep the old line; or drop the public page |
