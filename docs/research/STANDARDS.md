# Standards research (Job A)

Date checked: 2026-12-14. No standard text is copied. Descriptions are in my own words. Clause and appendix numbers are given only as labels.

## How to read the evidence

- "Direct" = I fetched the page myself.
- "Via search" = the fact comes from a search result summary of that page. iso.org returned HTTP 403 to my fetch tool, so every ISO status below is **via search**, not read directly. Re-check each ISO link in a normal browser before you put a status in the tool.
- "Secondary" = vendor, retailer, training site or copy of the code text. Not the publisher.
- Nothing here came from pirated copies. Some search hits were Scribd uploads of code text. I did not open them and I do not rely on them.

## 1. ASME BPVC Section V (Article 4, ultrasonic examination of welds)

**Current edition.** The 2025 edition (published 1 July 2025; in force from 1 January 2026 for new work, per a training site). Section V is on a two-year cycle, so the next edition is expected 2027 (my inference, not found on a page).
- ASME product page, 2025: https://www.asme.org/codes-standards/find-codes-standards/bpvc-v-bpvc-section-v-nondestructive-examination/2025/print-book (direct; the page shows empty template fields, so it does not itself prove the date).
- Date and page count: https://www.boutique.afnor.org/en-gb/standard/asme-bpvc-2025-section-v/section-v-nondestructive-examination/as786/447332 (AFNOR, secondary) and https://knowledge.bsigroup.com/products/section-v-nondestructive-examination-5 (BSI, secondary).
- Effective 1 Jan 2026: https://atlantisndt.com/blog/asme-section-v-ndt-requirements-guide (secondary).

**Appendices for PAUT, TOFD, FMC/TFM. Sources disagree. Check the 2025 text before you cite a number.**

| Topic | What secondary sources say (2019 to 2023 editions) | Confidence |
|---|---|---|
| TOFD | Article 4, Mandatory Appendix III | Two sources agree (Atlantis blog; a copy of the 2019 text I did not open) |
| PAUT manual raster, linear arrays | Mandatory Appendix IV | Two sources agree |
| PAUT encoded E-scan and S-scan | Mandatory Appendix V | Two sources agree. One other source puts "PAUT" in Appendix VIII, so this is a conflict. Unresolved. |
| UT procedure qualification | Mandatory Appendix IX | One source |
| Linearity checks (screen height, amplitude control) | Mandatory Appendices I and II | One source |
| FMC/TFM, 2019 to 2023 | Mandatory Appendix XI (title: Full Matrix Capture) | Evident cites it directly: https://ims.evidentscientific.com/en/learn/white-papers/total-focusing-method-amplitude-fidelity-estimation-using-an-analytical-model (vendor, secondary) |
| FMC weld examination, 2019 to 2023 | Nonmandatory Appendix F (title: weld examination using FMC) | Evident blog, 2020: https://ims.evidentscientific.com/en/insights/4-essentials-for-building-your-code-compliant-tfm-strategy-for-weld-inspection (secondary) |

**Big change in 2025 (secondary only).** Several sources say FMC left Article 4 in the 2025 edition. They disagree on where it went: "Article 3" in some, a new Subsection C (in-service techniques) in others.
- https://atlantisndt.com/blog/asme-section-v-ndt-requirements-guide
- https://www.scribd.com/document/951030254/2025-LRQA-BPVCV-Final-Format (a Scribd summary of changes, not opened; seen in search only)
- https://ped-online.com/asme-bpvc-latest-edition-major-changes/
- Evident, 12 Jan 2026, still says "ASME BPVC 2023 Section V" for the grid tool: https://ims.evidentscientific.com/en/insights/new-tfm-grid-verification

Action for the tool: label FMC/TFM rules as "ASME V 2023, Art. 4 App. XI" until someone with the 2025 book confirms the new location. Do not write "2025 App. XI".

**Scan-plan part touched:** the technique list (which appendix applies), procedure variables, calibration, TFM grid and amplitude checks.

## 2. Other standards

For each: edition, status, link, then one line on scope and the scan-plan part it touches.

| Standard | Current edition and status | Link | Governs (own words) / tool part |
|---|---|---|---|
| ASME B31.3 | 2024 edition, current. Page says it is on "stabilized maintenance" (changes still accepted). Direct. | https://www.asme.org/codes-standards/find-codes-standards/b31-3-process-piping ; ANSI: https://webstore.ansi.org/standards/asme/asmeb312024-2568503 | Process piping code. Points to Section V for the method and sets examination extent and acceptance for piping welds. Touches: "which examination, how much, which acceptance rule" (reference only, no accept/reject). |
| ISO 13588 | 2019, edition 2, confirmed 2024. A committee draft of edition 3 is open (ISO/CD 13588). No amendment seen. Via search. | https://www.iso.org/standard/72747.html ; draft https://www.iso.org/standard/90920.html | Phased array UT of welds: how to set up, sensitivity, testing levels. No acceptance levels. Touches: PAUT scan-plan and coverage. |
| ISO 10863 | 2020, edition 2. Edition 3 is a new project (drafting started). Via search. | https://www.iso.org/standard/75443.html ; new project https://www.iso.org/standard/93786.html | TOFD for welds (6 mm and up). No acceptance levels. Touches: TOFD setup, probe pairs, dead zones, coverage. |
| ISO 23864 | 2021, edition 1, under systematic review. EN ISO 23864:2021 is the same text. Via search (2026-12-14). | https://www.iso.org/standard/77203.html ; BSI https://knowledge.bsigroup.com/products/non-destructive-testing-of-welds-ultrasonic-testing-use-of-automated-total-focusing-technique-tfm-and-related-technologies-2 | Automated TFM and related technologies for fusion welds, 3.2 mm and thicker, with four testing levels (A to D). Touches: TFM scan plan, wave sets and grid. The title conflict noted at first is settled: the phased-array title belongs to ISO 13588. |
| ISO 23865 | 2021, edition 1, "under systematic review" note on one page. Via search. | https://www.iso.org/standard/78034.html ; preview https://cdn.standards.iteh.ai/samples/78034/f3ba67c26dde4fceb153356097aa9135/ISO-23865-2021.pdf (PDF text not readable by my tool) | General FMC/TFM use: principles, comparison with PAUT, equipment, imaging paths, adaptive TFM. No acceptance levels. Touches: TFM grid, wave sets, amplitude stability. |
| ISO 23243 | 2020, edition 1, confirmed 2026. Edition 2 is a new project (drafting). Via search. | https://www.iso.org/standard/75057.html ; new project https://www.iso.org/standard/95158.html | Vocabulary for array UT incl. FMC/TFM. Touches: UI labels, glossary, i18n term list. |
| ISO 18563-1 | 2022, edition 2 (instruments). Via search. | preview https://webstore.ansi.org/preview-pages/ISO/preview_ISO+18563-1-2022.pdf | Characterisation and checks of multichannel PA instruments. Touches: instrument limits (channels, delay resolution, sampling). |
| ISO 18563-2 | 2024, edition 2 (array probes). Via search. | iso.org ids 82513, 83174 and 86593 came back for the series; I could not tell which is which. https://www.iso.org/standard/82513.html | Checks on array probes after build. Touches: probe parameter definitions and tolerances. |
| ISO 18563-3 | 2024, edition 2 (complete system). Via search. | same as above | Checks of the whole PA system. Touches: system verification, not scan plan. |
| ISO 19285 | 2017, edition 1, confirmed 2022. Edition 2 is at committee draft stage. Via search. | https://www.iso.org/standard/64266.html ; draft https://www.iso.org/standard/90914.html | Acceptance levels for PAUT of full-penetration ferritic welds, 6 mm and up, tied to ISO 5817 quality levels. Touches: nothing yet. Policy: do not output accept/reject. |
| ISO 15626 | 2018, edition 2, confirmed 2023. Via search. | https://www.iso.org/standard/72746.html | Acceptance levels for TOFD, 6 to 300 mm ferritic. Same policy. |
| ISO 17640 | 2018, edition 4, confirmed 2023. Edition 5 is at DIS (enquiry). Via search. | https://www.iso.org/standard/69611.html (id is my best match; check) ; DIS https://www.iso.org/standard/90918.html | Manual UT of welds (8 mm and up): techniques, testing levels. Touches: conventional UT scan-plan, probe angle and beam coverage. |
| ISO 11666 | 2018, edition 2, confirmed 2023. Edition 3 is at DIS. Via search. | https://www.iso.org/standard/69610.html ; DIS https://www.iso.org/standard/90916.html | Acceptance levels AL2 and AL3 for manual UT per ISO 17640. Same policy. |
| ISO 22825 | 2017, edition 3, confirmed 2022. Edition 4 working draft. Via search. | https://www.iso.org/standard/69428.html ; draft https://www.iso.org/standard/90915.html | UT of austenitic and nickel-alloy welds: how to build a procedure. Touches: warnings and limits for coarse grain (attenuation, beam skew). |
| ISO 16810 | 2024, edition 2 (general principles). Not an EN 583 renumber in name only: it replaces the 2012 edition. Via search. | https://www.iso.org/standard/86362.html | General UT rules. Scan plans and acceptance are left to product standards. Touches: plan structure. |
| ISO 16811 | 2025, edition 2 (sensitivity and range setting). 2012 edition withdrawn. Via search. | https://www.iso.org/standard/86364.html | Time base and gain setting for manual single-probe A-scan. Touches: calibration step. |
| ISO 16826 | 2025 edition, current (perpendicular flaws, tandem and LLT, 40 to 500 mm). Via search. I did not get its own page. | catalogue: https://www.iso.org/committee/52410/x/catalogue/ | Detection of flaws near 90 degrees to the surface. Touches: tandem or special-path coverage. |
| ISO 16828 | 2025, edition 2, published July 2025 (TOFD principles). 2012 edition withdrawn. Via search. | https://www.iso.org/standard/86368.html | TOFD detection and sizing principles. Touches: TOFD time window, dead zone, lateral wave. |
| ISO 2400 | 2025, edition 3. Block renamed "standard block". 2012 edition withdrawn. Via search. | https://webstore.ansi.org/preview-pages/ISO/preview_ISO+2400-2025.pdf ; AFNOR https://www.boutique.afnor.org/en-gb/standard/iso-24002025/nondestructive-testing-ultrasonic-testing-specification-for-standard-block-/xs145935/442311 | Dimensions, material, use of block No. 1 (V1). Touches: V1 geometry in the library (waits on the dimensions). |
| ISO 7963 | 2022, edition 3. Still says "calibration block". Via search. | https://www.boutique.afnor.org/en-gb/standard/iso-79632022/nondestructive-testing-ultrasonic-testing-specification-for-calibration-blo/xs140756/335803 ; preview https://webstore.ansi.org/preview-pages/ISO/preview_ISO+7963-2022.pdf | Same for block No. 2 (V2). Touches: V2 outline. |
| AWS D1.1/D1.1M | 2025, 25th edition, released April 2025. One AWS page mentions "AMD1"; I could not confirm an amendment. | https://www.aws.org/about/news/d11-release/ ; https://www.aws.org/standards-and-publications/codes-and-standards/d1-1/ | Structural steel welding code with its own UT clauses and acceptance. Touches: structural UT plan and its angle/reference rules (reference only). |
| API RP 5UE | **Status unclear.** BSI lists the 2005 edition as current; DIN lists it with Addendum 1 (2009); one retailer shows a reaffirmation "R2025" and another shows a superseded date of 2020. Check api.org. | https://knowledge.bsigroup.com/products/recommended-practice-for-ultrasonic-evaluation-of-pipe-imperfections ; https://shop.standards.ie/en-ie/standards/api-rp-5ue-2005-inc-add-1-2009-r2025--97208_saig_api_api_3632387 | Prove-up (sizing) of pipe imperfections by UT, with two crack-sizing methods. Touches: sizing helper only. |
| API 1104 | 22nd edition, published 2021. A retailer lists errata (2023) and an Addendum 1 dated 2026; not confirmed on api.org. Direct (api.org page is brief and gives no dates). | https://www.api.org/products-and-services/standards/important-standards-announcements/1104 | Pipeline girth welding, including NDT of those welds. Touches: pipeline weld joint presets. |

**Renumbering note (EN 583 to ISO 16810/16811/16826/16828):** these four are now ISO documents with new editions (2024 and 2025). I found no page that lists an exact EN 583 clause map. Do not assume clause equality with the old EN 583 parts.

## 3. FMC/TFM grid resolution and amplitude fidelity (public sources only)

I could not read the code text. All numbers below come from vendor and academic sources.

| # | Number | Attributed to | Source | Primary or secondary |
|---|---|---|---|---|
| 1 | Amplitude fidelity must not exceed **2 dB** | ASME Section V, Art. 4, Mandatory App. XI (2019 to 2023). Same article also cites ISO/DIS 23865 for 2 dB | Evident white paper (Badeau, Painchaud-April, Kwan): https://ims.evidentscientific.com/en/learn/white-papers/total-focusing-method-amplitude-fidelity-estimation-using-an-analytical-model | Secondary (vendor). Cites the code. |
| 2 | Same 2 dB limit; ISO 23865:2021 uses the term "amplitude stability", ASME uses "amplitude fidelity"; ASME 2023 allows proof by calculation or by experiment | ASME V 2023 and ISO 23865:2021 | Evident, 12 Jan 2026: https://ims.evidentscientific.com/en/insights/new-tfm-grid-verification | Secondary |
| 3 | 2 dB, or 4 dB if sizing does not use absolute amplitude. Page names "ASME V" for the 2 dB and "other standards" for 4 dB, with no clause | ASME V (2 dB); unnamed standards (4 dB) | Eddyfi blog, 16 Dec 2019: https://blog.eddyfi.com/en/code-compliant-amplitude-fidelity-for-tfm | Secondary. **The 4 dB case is not tied to any clause.** |
| 4 | Evident: "must not exceed 2 dB"; fix by finer grid, smaller zone or higher frequency; no pixel size number | ASME V Art. 4 (2019) App. XI | Evident blog, 18 May 2020: https://ims.evidentscientific.com/en/insights/4-essentials-for-building-your-code-compliant-tfm-strategy-for-weld-inspection | Secondary |
| 5 | Grid about **lambda/10** needed for under 2 dB with normal (RF) TFM; model gives lambda/9.9. With TFM envelope about **lambda/3.3**. Examples: 0.27 dB at lambda/20, 0.82 dB at lambda/10 (lambda0 is the centre-frequency wavelength) | Not a code value. Empirical and model result, tied to the 2 dB limit | Same Evident white paper as row 1 | Secondary |
| 6 | With envelope on, about lambda/4 gives the same fidelity (2 dB) as lambda/8 without it; about 3.8 vs 7.8 points per wavelength | Not a code value | https://ims.evidentscientific.com/en/learn/white-papers/use-of-the-total-focusing-method-with-the-envelope-feature (seen in search only, not opened) and https://ims.evidentscientific.com/en/insights/all-your-flaws-revealed-tfm-imaging-that-you-can-trust (search only) | Secondary, **not verified by me** |
| 7 | Pixel lambda/10 gave under 0.5 dB in a vendor example; a coarse 128x128 grid (about 0.4 lambda) exceeded 2 dB | Not a code value | Zetec: https://www.zetec.com/how-topaz64-helps-operators-maintain-code-compliant-amplitude-fidelity/ (search summary only) | Secondary, **not opened** |
| 8 | Eddyfi "Auto" grid is lambda/5; Capture shift step lambda/20 | Software setting, not a code value | Eddyfi blog (row 3) | Secondary |
| 9 | Verification shifts the grid by lambda/20 in each direction (20 steps); lambda is the shortest wavelength in the active group | Tool behaviour that implements the code check | Evident Jan 2026 (row 2) | Secondary |
| 10 | 4 pixels per cycle is accurate for same-bandwidth range; envelope error about -0.34 dB vs -2.74 dB for full-wave rectification | Academic result | Strathclyde paper: https://core.ac.uk/download/328790972.pdf (search summary only) | Primary research paper, but not the code. **Not opened.** |
| 11 | Rule of thumb lambda/5 (conservative lambda/10) | Calculator site convention | https://ndtinspect.com/calculators/paut-tfm-grid-sizing/ | Secondary, hobby tool |

**Where sources disagree.** Numbers range from 4 points per cycle (about lambda/4) to lambda/10 for the same 2 dB aim. The cause is the amplitude method (RF vs envelope), bandwidth, and wave mode. There is no single "pixel size must be X" number in any public source I found. The only public hard number is the 2 dB amplitude fidelity limit, and it is secondary-only (the code itself is not public). The tool should compute fidelity from the grid and show 2 dB as "the limit reported by vendor documents", and not hard-code a pixel rule.

**Not found:** the exact clause or paragraph number of the 2 dB rule in App. XI; the exact ISO 23865 clause for amplitude stability; any public text of the 2025 location of FMC rules.

## 4. Essential variables per technique (topics only)

Public facts found:
- Article 4 keeps a table of procedure variables, each marked essential or nonessential. Changing an essential one needs requalification by demonstration. Changing a nonessential one needs only a revised document. Source: https://atlantisndt.com/blog/asme-section-v-ndt-requirements-guide (secondary). The actual lists per technique (TOFD, PAUT, FMC) are **not found** in any public source I could read.
- FMC/TFM topics named by Evident (2019 code): scan plan content (coverage of the exam volume, joint geometry, wave sets, grid density, scan pattern with index and scan offsets, zero datum, number of scan lines); calibration paths must match exam paths and index offsets; the calibration block thickness should be near the part thickness; wave sets must include self-tandem modes, not only direct paths. Source: row 4 link above (secondary).
- ISO side: ISO 23865 includes an annex on imaging paths and adaptive TFM, and wants experimental verification of amplitude stability to be reported. Source: row 2 link and the DIN table of contents https://www.din.de/de/mitwirken/normenausschuesse/nmp/veroeffentlichungen/wdc-beuth:din21:335355825/toc-3238884/download (secondary).
- For PAUT and TOFD I found **no public topic list** beyond the general idea above. Do not invent one.

## 5. Gaps, in short

1. No iso.org page could be fetched (403). All ISO statuses are via search summaries of those pages.
2. 2025 ASME location of FMC is disputed between sources.
3. ISO 23864 title conflict: settled on 2026-12-14, see the table.
4. API RP 5UE status unclear.
5. ISO 16811, 16810, 16828 page ids come from search results; I read none of them directly.
