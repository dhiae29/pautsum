# Library data sources (Job B)

Date checked: 2026-12-14. I fetched single pages by hand. I did not crawl or bulk-download. "Not found" means I looked and did not find it, not that it does not exist.

## 1. Plain answer

- Public sources give **probe** numbers well: frequency, element count, pitch, elevation, aperture, and outer size.
- Public sources give **wedge** numbers badly. Most vendors publish only the nominal angle and the outer size. The numbers a delay-law engine needs (velocity, first-element height, first-element offset, roof angle) are rarely public.
- Only **one** array+wedge pair has every number public (Section 4, example 1). It comes from a sample sheet inside an old catalog, so treat it as a test case, not as a production value.
- Site terms of use: **I did not read any site's terms.** Only robots.txt was checked. Ask a lawyer or the vendor before you bulk-collect. The library plan in CLAUDE.md (parameters only, hand-entered, source URL and date) is the safe route.

## 2. Vendor by vendor

| Vendor | Public pages or PDFs found | Fields published | Size | robots.txt (checked 2026-12-14) |
|---|---|---|---|---|
| **Evident** (ex Olympus) | Weld series probes: https://ims.evidentscientific.com/en/probes/phased-array/weld-series . Wedge table: https://ims.evidentscientific.com/en/probes/wedges . Ordering code guide: https://ims.evidentscientific.com/en/probes/phased-array/pa-ordering | Probe: part no., frequency, elements, pitch, aperture, elevation, outer L/W/H. Wedge: part no., probe type, nominal angle in steel, recommended sweep, outer L/W/W with IHC/H, pipe curvature ranges. No bandwidth. No wedge velocity, no first-element height, no offsets. The page only defines the offset terms. | Weld series page: 6 probes. Wedge page: about 60 part numbers. | Rules for all agents block /product-fragments/, /graphql/, store and search pages. Nothing blocks /probes/. No crawl-delay. Quote: "Disallow: /graphql/*". https://ims.evidentscientific.com/robots.txt |
| **Evident / Olympus legacy** | 2016 catalog, PDF: https://www.qnde.ca/wp-content/uploads/2022/03/Olympus-Phase-Array-Probe-Catalog-2016-08-12.pdf (a third-party host; Evident's own copy not found). Distributor copy: https://pdf.directindustry.com/pdf/evident-olympus-scientific-solutions/phased-array-probes-wedges/17434-1068111.html | Probe table as above. Plus a **sample wedge specification sheet** with angle, velocity, first-element height, primary and secondary offset, roof angle (Section 4, example 1). Says a Probe Test Data Sheet ships with each probe (that is where bandwidth lives; not public). | Not counted | Third-party host not checked. |
| **Eddyfi** | PAUT catalog, dated 2023-12-05 in file data: https://www.eddyfi.com/doc/ProductsDownloadables/Eddyfi-PAUT-Product-Catalog-2023-12-08.pdf | Probe: part no., frequency, elements, aperture, pitch, elevation, cable. Wedge: part no., nominal angle (for example 55S), outer L/W/H, "contact for dimensions" for some. Contoured wedges "on request". No velocity, no first-element height, no offsets, no roof, no bandwidth. | 27-page catalog. Weld section: about 16 probes and 12 wedge numbers. | Rules for all other agents: Disallow admin and api paths, Crawl-delay: 2. Quote: "Crawl-delay: 2". https://www.eddyfi.com/robots.txt |
| **Zetec** | Phased array probes and wedges catalog, Rev 06/11 (file path says 2015): https://www.zetec.com/wp-content/uploads/2015/05/10040686-R01_ZETEC-Phased-Array-UT-Probes_Catalog.pdf | Probe: frequency, elements, pitch, primary and secondary aperture, outer size. **Wedge: wedge angle, L/W/H, H1 (first-element height), X1 (first-element position), Y1 (secondary offset)**. This is the best public wedge geometry I found. No velocity (Rexolite named, no number). No roof angle. | Not counted | zetec.com robots: first group allows all but also says "ai-train=no" and disallows named AI crawlers (ClaudeBot, GPTBot and others). Quote: "Content-Signal of search=yes,ai-train=no,use=reference". A hand-copy of parameters is not a crawler, but this is a clear signal. https://www.zetec.com/robots.txt |
| **Sonatest** | Transducer catalog: https://sonatest.com/download_file/force/d7ac2271-3317-4399-9b7e-2602ae83cada/732 . Dual-linear-array sheet (2023-09-21 file date): https://sonatest.com/download_file/f6a6102b-45c5-48ba-8238-748d7e32cbbf/466 | Search says catalog has PA sections (X Series, Daah Series), wedge contouring and wheel probes. **I could not read the pages** (images). Fields not verified. | Not counted | Only /application/ and captcha paths blocked. No crawl-delay. https://www.sonatest.com/robots.txt |
| **Imasonic** | **Not found.** No public probe or wedge datasheet reached by search. | not found | not found | Allows all for the general group; disallows named AI crawlers (ClaudeBot included). https://www.imasonic.com/robots.txt |
| **Doppler (Guangzhou)** | Only a distributor listing and Alibaba storefront: https://www.goldsupplier.com/provide/p100767127.html , https://cndoppler.en.alibaba.com/company_profile.html . No datasheet with pitch or elevation. | Probe family names, wedge material (Rexolite), 1-3 composite. No numbers. | not found | Doppler site not identified, not checked. |
| **Vermon NDT** | Online store with a "build your probe" tool, launched May 2023: https://prnewswire.com/news-releases/phased-array-ultrasonic-testing-paut--probes-now-just-a-click-away-with-vermon-ndts-new-online-store-301834812.html . Store: https://www.pautprobes.com | Probe families: High Density, Types 00, 10, 11, 12, 15 low-profile, 31/32, dual matrix, P1, PX1 (names only, via search). Field list not checked. | Not counted | Store robots block account and checkout pages; AI crawlers (ClaudeBot listed) get "Crawl-delay: 10". Quote: "Crawl-delay: 10". https://www.pautprobes.com/robots.txt . Also vermon.com robots: blocks filter URLs such as "/*?*center_frequency=". https://www.vermon.com/robots.txt |
| **Waygate / Krautkramer** (Baker Hughes) | Catalog 01/2020 (hosted by a distributor): https://www.testekndt.net/wp-content/uploads/2021/09/Waygate-Technologies_phased_array_catalog_r2.pdf . Product page: https://www.bakerhughes.com/waygate-technologies/industrial-ultrasonic-testing/ultrasonic-probes-and-transducers/krautkramer-phased-array-probes | Probe: aperture, frequency, elements, pitch, elevation, cable, case dims. Wedge: incident angle (36 deg), Z-offset (array centre to wedge bottom), WF (array centre to wedge front), outer dims C/D/E/F. No velocity. No roof angle. Site says "over 600" probe options (via search). | Catalog: tables of about 7 standard probes per family, 6 standard wedges | bakerhughes.com robots: Disallow /core/, /profiles/, /admin/, /search/; nothing on Waygate pages or PDFs. No crawl-delay. https://www.bakerhughes.com/robots.txt |
| **Phoenix** | **Not found.** No probe data page found. | not found | not found | phoenixisl.com robots: one rule, "Disallow: /wp-admin". Not clear this is the right company. https://www.phoenixisl.com/robots.txt |
| **SIUI** | Brochure copy: https://propribory.ru/static/upl/21-11-2018/UC_GkrsJBWnsfPIV/PA-and-TOFD-probe.pdf (an unofficial host, 2018 upload) | Ordering code gives frequency, elements, pitch, elevation. Says wedge angle and delay are replaceable and customizable. No wedge numbers. | not counted | siui.com/robots.txt returned 404 (no file). |
| **Sonotron and others** | **Not found.** | not found | not found | sonotronndt.com/robots.txt returned 404. |

Other public catalogs seen (not checked in depth): Berg Engineering general probe brochure https://www.bergeng.com/mm5/downloads/kb/GeneralPhasedProbe/General-Probe-Brochure.pdf ; Applus transducer PDF https://www.applus.com/dam/Energy-and-Industry/GLOBAL/Energy-and-Industry-PDFs/PDF-E-I-services-and-categories/Non-Destructive-Testing-PDFs/Applus--Ultrasonic-transducers---accessories.pdf.pdf ; MHI/Zetec Japan catalog https://www.mhi.com/jp/group/technodenshi/products/zetecut/pdf/catalog_01.pdf .

## 3. Fields usually missing from public sources

1. Wedge sound velocity (only in vendor software databases and sample sheets).
2. First-element height and first-element offset (primary and secondary). Only Zetec (H1, X1, Y1) and Waygate (Z-offset, WF) publish anything.
3. Roof angle. Only the Olympus sample sheet shows it (value 0).
4. Probe bandwidth and measured centre frequency (in the test sheet shipped with each probe).
5. Numeric contour data. Vendors give a curvature range or "on request".
6. Element width and kerf, backing and damping, and exact element gap.
7. Evident points users to a database in OmniScan or TomoView, plus a wedge specification sheet in the box. Source: https://ims.evidentscientific.com/en/probes/wedges . Not public as a download that I found.

## 4. Worked examples of array + wedge pairs

**Example 1. Complete. Evident/Olympus 5L16-A1 on SA1-N60S-IHC.** Source: Olympus 2016 catalog (link in Section 2). The wedge sheet in that catalog is a sample and lists the probes 2L16-A1, 5L16-A1 and 10L32-A1 as fitting.
- Probe 5L16-A1 (part U8330070): 5.0 MHz, 16 elements, pitch 0.60 mm, aperture 9.6 mm, elevation 10.0 mm.
- Wedge SA1-N60S-IHC, OmniScan values: angle 39.00 deg, velocity 2330 m/s, height 5.00 mm, primary offset -27.30 mm, secondary offset 0.00 mm, orientation normal. TomoView values: roof angle 0.000, height 5.000 mm, primary offset 3.000 mm, secondary offset 20.000 mm, wedge reference position -30.300 and -20.000 mm, length 30.300 mm, width 40.000 mm, footprint flat.
- Public outer size for SA1-N60S today: 30 x 30 x 16 mm, width 40 with IHC: https://ims.evidentscientific.com/en/probes/wedges
- Caveats: the sample sheet uses two different reference-point conventions (OmniScan vs TomoView); the two primary offsets do not match each other because of that. Test them against a ray-trace before trusting. The sheet is a sample from 2016, not a promise that current wedges have these values. Bandwidth is missing.

**Example 2. Nearly complete. Zetec AM-5MHz on AM-55SW.** Source: Zetec catalog Rev 06/11 (link in Section 2).
- Probe AM-5MHz: 5.0 MHz, 16 elements, pitch 0.60 mm, primary aperture 9.60 mm, secondary aperture 10.00 mm, case 16 x 30 x 25 mm.
- Wedge AM-55SW: wedge angle 36.0 deg, length 23.50, width 30.00, height 12.48 mm, H1 4.00 mm, X1 2.73 mm, Y1 15.00 mm; nominal 55 deg shear in steel, optimised 30 to 70 deg.
- Missing: wedge velocity (the catalog names Rexolite only). A Rexolite 1422 value of about 2360 m/s appears in distributor data: https://www.knowde.com/stores/c-lec-plastics/products/rexolite-1422 (93,000 in/s) and https://aimg.as-1.co.jp/c/67/2190/40/67219040cat.pdf (2360 m/s). That is a material value, not a measured value for this wedge. The Olympus sheet in example 1 uses 2330 m/s, so the sources differ by about 1 percent. Roof angle not given.

**Example 3. Incomplete. Waygate/Krautkramer 115-100-003 with standard shear wedges.** Source: Waygate catalog 01/2020 (link in Section 2).
- Probe: aperture 16 x 10 mm, 5 MHz, 16 elements, pitch 1.0 mm, elevation 10.0 mm (my reading of one table row; check the column alignment in the PDF).
- Wedges list incident angle 36 deg, Z-offset (10.6 to 35.3 mm across the six wedges) and WF (front distance). Which wedge fits which probe I did not confirm.
- Missing: velocity, roof angle, secondary offset.

**Not complete:** Evident and Eddyfi public tables. They give angle and outer size only. Imasonic, Doppler, Phoenix, SIUI, Sonotron, Sonatest: no usable pair found. Vermon: not checked in depth.

Conclusion: only example 1 is complete. For every other pair the library must store `null` for the missing fields, as CLAUDE.md requires.

## 5. Public sources for material properties

| Property | Source | What it gives | Limits |
|---|---|---|---|
| Longitudinal velocity | Evident table, 36 materials: https://ims.evidentscientific.com/en/learn/ndt-tutorials/thickness-gauge/appendices-velocities | Longitudinal only, in in/us and m/s. For example steel 1020 5890 m/s, aluminium 6320 m/s, 302 stainless 5740 m/s. Page calls the values "only a general guide". | No shear, no density, no attenuation. A second Evident page gives ranges that differ from these single values (https://ims.evidentscientific.com/en/learn/ndt-tutorials/thickness-gauge/calibration). |
| Velocity, method | ASTM E494, practice for measuring ultrasonic velocity: https://store.astm.org/e0494-15.html | Method to measure longitudinal and shear velocity; density needed for derived values | Paid standard. Method only. |
| Shear velocity, density | Reference chart copies on Scribd (https://www.scribd.com/doc/287778690/Reference-Chart-Velocity-Chart) | Longitudinal, transverse, impedance | Unofficial copy of an unknown owner. Do not use without the original. |
| Density | Not found as one clean public table. MatWeb and handbooks are options, but I did not check their terms. | not found | Choose a source with a licence you can cite. |
| Attenuation | Waygate blog, at 2 MHz: forged steel under 10 dB/m, rolled steel under 18 dB/m, castings 40 to 80 dB/m. https://www.bakerhughes.com/blog/sound-attenuation-characteristics | Rough steel values, by product form | Per metre, frequency stated only as 2 MHz. No aluminium. |
| Attenuation, research | Ono review on shear-wave attenuation in engineering materials: https://escholarship.org/content/qt57q7h5xq/qt57q7h5xq.pdf?t=qgqy4k (search only, not opened) | Frequency dependence | Not opened. |
| Wedge material | Rexolite 1422, about 2360 m/s: see example 2 | one number | Secondary (distributor). |

Rule for the library: treat any velocity from a table as a typical value, label it so, and let the user override it. Evident's own advice is to measure velocity on a sample of known thickness.

## 6. What I could not verify

- Terms of use for every site (not read).
- Contents of the Sonatest catalog (image PDF).
- Imasonic, Doppler, Phoenix, Sonotron, SIUI official data.
- The probe-to-wedge mapping inside the Waygate tables.
- That the Olympus sample sheet matches any wedge in current production.

## 7. Sources used in the built-in library (read 2026-12-14)

The link is in every record. Only numbers were taken, no text, pictures or logos.

- Materials: Jordan University table (metals), Onda tables (solids, plastics), signal-processing.com table, the Rexolite 1422 page on knowde.com. Loss of L waves: Ono 2020, Applied Sciences 10 (CC BY 4.0).
- Probes and wedges: Evident web pages, Olympus catalog of 2016 (qnde.ca), Eddyfi catalog of 2023, Waygate catalog r2, Zetec catalog.
- Left empty because two places in the same catalog disagree: pitch of Eddyfi 2.25L64-A12-48X10, 2.25L64-A12-38.4X12 and 2.25DM2x30-MED.
- Left out: Evident SA15-N60S and the SNW rows ending in AQ, for the same reason.
