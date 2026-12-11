// Reference and calibration blocks as geometry records (ROADMAP.md 3.8).
// Dimensions only, each with its source; values no public source gives are null and not drawn.
import { quadrantEndProfile, stepWedgeProfile, plateProfile, type Profile } from '../geometry/profile.ts';

export interface BlockRecord {
  id: string;
  name: string;
  standard: string | null;
  /** Dimensions in mm as stated by the sources; null = not found in a public source. */
  dims: Record<string, number | null>;
  /** Values that differ between versions or suppliers: the user picks one. */
  options?: Record<string, number[]>;
  /** Modelling assumptions not stated by a source, shown to the user. */
  assumptions?: string[];
  sources: string[];
  checked: string;
  status: 'generic' | 'partial' | 'planned';
  /** What the profile includes and leaves out. */
  modelled: string;
  profile: (() => Profile) | null;
}

const mm = 1e-3;

export const BLOCKS: BlockRecord[] = [
  {
    id: 'v1-iso2400', name: 'V1 block (No. 1)', standard: 'ISO 2400 (current edition 2025; dimensions not checked against the standard)',
    // Small hole: suppliers sell both 1.5 mm (BS 2704 V1/5 or A2 heritage) and 3.0 mm (EN 12223 / ISO 2400:2012) versions,
    // so it is an option, not one value. Positions of the holes, slots and step are in no public source we could read.
    dims: {
      length: 300, height: 100, thickness: 25, radius: 100, hole_large_diameter: 50,
      slot_deep_depth: 6.0, slot_deep_width: 2.0, slot_radiused_radius: 25.0, slot_radiused_depth: 1.5, slot_radiused_width: 3.0,
      section_1: 85, section_2: 91, section_3: 100,
      insert_diameter: 50, insert_length: null,
      hole_small_x: null, hole_small_z: null, hole_large_x: null, hole_large_z: null, slot_x: null, step_x: null, step_length: null,
    },
    options: { hole_small_diameter: [1.5, 3.0] },
    assumptions: ['R100 centre on the scanning surface 200 mm from the square end (radius = height). Engraved zero mark = radius centre per supplier usage notes; the 200 mm value itself is not in a source we could read. Measure to confirm.'],
    sources: [
      'https://sonatest.com/products/calibration-blocks/standard-blocks/v2-a4-block (on 2026-12-11 this URL served the page titled "V1 / A2 Block": 300 × 100 × 25 mm, R100, 1.5 mm and 50 mm holes, ISO 2400)',
      'https://fidgeon.co.uk/?p=11999 (300 × 100 × 25 mm, R100, 3.0 mm and 50 mm holes, EN 12223 and ISO 2400; 1.5 mm hole = older V1/5 (A2); two optional slots at the zero point)',
      'https://www.ndetech.org.in/IIW-Type-1-Calibration-Block-Aluminum-Metric-Version (slots 6.0 deep × 2.0 wide and R25.0 × 1.5 deep × 3.0 wide; 1.5 mm hole)',
      'https://www.slideshare.net/KirtiNDT/iiw-v1-ultrasonic-calibartion-block (same slot sizes; 1.5 mm and 50 mm holes)',
      'https://ndtmachine.com/product/calibration-block-v1/ (sections giving 85, 91 and 100 mm; variants ISO 2400:2012 with 3 mm hole and BS 2704:1978 with 1.5 mm)',
      'https://ims.evidentscientific.com/en/probes/single-and-dual-element/test-blocks (metric block with Lucite plug: insert exists, size not given)',
      'https://webstore.ansi.org/preview-pages/ISO/preview_ISO+2400-2025.pdf (edition status only)',
    ],
    checked: '2026-12-11', status: 'partial',
    modelled: 'Profile 300 × 100 mm with the R100 end centred on the scanning surface. Holes, slots, insert and the 85/91/100 mm sections are recorded by size but not placed: their positions are not in a public source.',
    profile: () => quadrantEndProfile(300 * mm, 100 * mm),
  },
  {
    id: 'v2-iso7963', name: 'V2 block (No. 2)', standard: 'ISO 7963:2022 (BS 2704 A4)',
    // Hole: suppliers disagree (NDE Flaw: 1.5 mm at 12.5 mm thick, 5 mm at 20 mm; Fidgeon: 5.0 mm at 12.5 mm), so it is an option.
    // centre_from_r25_end = 25 would follow from 75 = 25 + 50 IF both arcs are block ends sharing one centre on the scanning
    // face; no source states the arcs' sides, so it stays null.
    dims: { length: 75, height: 43, radius_1: 25, radius_2: 50, centre_from_r25_end: null, hole_x: null, hole_z: null, scale_min_deg: 35, scale_max_deg: 75, tolerance: 0.1 },
    options: { thickness: [12.5, 20, 25], hole_diameter: [1.5, 5.0] },
    assumptions: ['R25 and R50 share one centre, marked by the central graduation (supplier usage note).'],
    sources: [
      'https://sonatest.com/products/calibration-blocks/standard-blocks/v1-a2-block (on 2026-12-11 this URL served the page titled "V2 / A4 Block": 75 × 43 × 20 mm, also 12.5 and 25 mm thick; R25 and R50; 1.5 mm SDH; ISO 7963 Annex A.1)',
      'https://www.fidgeon.co.uk/ndt/v2-calibration-block/ (75 × 43 × 12.5 mm, also 25 mm; R25 and R50; 5.0 mm hole; scales 35° to 75°)',
      'https://ndeflawtechnologies.com/V2-Calibration-Test-Block-METRIC-VERSION (12.5 mm: 1.5 mm hole; 20 mm: 5 mm hole; scales 35° to 75°; BS 2704 A4)',
      'https://fidgeon.co.uk/?p=12003 (common centre of the radii, as relayed by the user; not re-read by us)',
      'ISO 7963:2006 dimensional tolerance ±0.1 mm, as relayed by the user from the iTeh preview; the preview file could not be read here',
      'https://www.iso.org/standard/82822.html (edition status)',
    ],
    checked: '2026-12-11', status: 'planned',
    modelled: 'Not modelled yet: no public source gives where the centre sits or which ends the radii form.',
    profile: null,
  },  {
    id: 'step-wedge-5', name: 'Step wedge, 5 steps (generic)', standard: null,
    dims: { step_width: 20, t1: 5, t2: 10, t3: 15, t4: 20, t5: 25 },
    sources: ['generic (UltraSim parametric builder)'], checked: '2026-12-11', status: 'generic',
    modelled: 'Flat scanning surface, flat steps underneath.',
    profile: () => stepWedgeProfile(20 * mm, [5, 10, 15, 20, 25].map((t) => t * mm)),
  },
  {
    id: 'plate-generic', name: 'Plate or user-built block', standard: null,
    dims: { length: 200, thickness: 25 }, sources: ['generic (UltraSim parametric builder)'], checked: '2026-12-11', status: 'generic',
    modelled: 'Flat plate with side-drilled and flat-bottom holes placed by the user.',
    profile: () => plateProfile(200 * mm, 25 * mm),
  },
];
