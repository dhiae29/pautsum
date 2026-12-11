// Reference and calibration blocks as geometry records (ROADMAP.md 3.8).
// Dimensions only, each with its source; values no public source gives are null and not drawn.
import { quadrantEndProfile, stepWedgeProfile, plateProfile, type Profile } from '../geometry/profile.ts';

export interface BlockRecord {
  id: string;
  name: string;
  standard: string | null;
  /** Dimensions in mm as stated by the sources; null = not found in a public source. */
  dims: Record<string, number | null>;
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
    // Small hole: sources disagree (Sonatest 1.5 mm for its ISO 2400 block; Fidgeon 3.0 mm for its EN 12223 / ISO 2400
    // block and 1.5 mm for the older BS 2704 V1/5), so it stays null until checked against ISO 2400.
    dims: { length: 300, height: 100, thickness: 25, radius: 100, hole_small_diameter: null, hole_large_diameter: 50, hole_small_x: null, hole_small_z: null, hole_large_x: null, hole_large_z: null },
    sources: [
      'https://sonatest.com/products/calibration-blocks/standard-blocks/v2-a4-block (on 2026-12-11 this URL served the page titled "V1 / A2 Block": 300 × 100 × 25 mm, R100, 1.5 mm and 50 mm holes, ISO 2400)',
      'https://fidgeon.co.uk/?p=11999 (300 × 100 × 25 mm, R100, 3.0 mm and 50 mm holes, EN 12223 and ISO 2400)',
      'https://webstore.ansi.org/preview-pages/ISO/preview_ISO+2400-2025.pdf (edition status only)',
    ],
    checked: '2026-12-11', status: 'partial',
    modelled: 'Profile 300 × 100 mm with the R100 end centred on the scanning surface (the quadrant meets top and bottom because R = height). Holes, slots and the 91 mm Perspex step are not placed: their positions are not in a public source.',
    profile: () => quadrantEndProfile(300 * mm, 100 * mm),
  },
  {
    id: 'v2-iso7963', name: 'V2 block (No. 2)', standard: 'ISO 7963:2022',
    dims: { length: 75, height: 43, thickness: 20, radius_1: 25, radius_2: 50, hole_diameter: 1.5, centre_x: null, hole_x: null, hole_z: null },
    sources: [
      'https://sonatest.com/products/calibration-blocks/standard-blocks/v1-a2-block (on 2026-12-11 this URL served the page titled "V2 / A4 Block": 75 × 43 × 20 mm, also 12.5 and 25 mm thick; R25 and R50; 1.5 mm SDH)',
      'https://www.iso.org/standard/82822.html (edition status)',
    ],
    checked: '2026-12-11', status: 'planned',
    modelled: 'Not modelled yet: the outline (where the two radii meet the 43 mm height) is not in a public source.',
    profile: null,
  },
  {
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
