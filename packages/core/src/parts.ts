const mm = (v: number) => v / 1000;

/**
 * Every component with its fields and their first values. The first values are examples, not recommendations.
 * The order is the order on the screen.
 */
export const PARTS = {
  plate: { thickness: mm(20), width: mm(200) },
  'pipe-girth': { od: mm(219.1), thickness: mm(12.7), width: mm(200) },
  'pipe-long': { od: mm(508), thickness: mm(12.7), width: mm(200) },
  counterbore: {
    od: mm(219.1),
    thickness: mm(18),
    width: mm(200),
    counterDepth: mm(2),
    counterLength: mm(15),
    counterAngle: 14,
  },
  taper: {
    thickness: mm(20),
    thickness2: mm(30),
    width: mm(250),
    taperStart: mm(20),
    taperAngle: 14,
    taperOn: 'back',
  },
  't-joint': { thickness: mm(25), width: mm(200), branchThickness: mm(20), branchHeight: mm(80) },
  'y-joint': {
    thickness: mm(25),
    width: mm(250),
    branchThickness: mm(20),
    branchHeight: mm(80),
    branchAngle: 60,
  },
  'k-joint': {
    thickness: mm(25),
    width: mm(350),
    branchThickness: mm(16),
    branchHeight: mm(100),
    branchAngle1: 60,
    branchAngle2: 60,
    branchGap: mm(40),
  },
  'lap-joint': { thickness: mm(12), thickness2: mm(12), width: mm(200), overlap: mm(40) },
  'nozzle-set-on': { thickness: mm(30), width: mm(200), branchThickness: mm(15), branchHeight: mm(100) },
  'nozzle-set-in': {
    thickness: mm(30),
    width: mm(200),
    branchThickness: mm(15),
    branchHeight: mm(80),
    projection: mm(20),
  },
  shaft: {
    diameter: mm(150),
    length: mm(600),
    bore: 0,
    endDiameter: mm(120),
    endLength: mm(120),
    keywayStart: mm(200),
    keywayLength: mm(100),
    keywayDepth: mm(10),
  },
  bolt: {
    diameter: mm(48),
    length: mm(250),
    pitch: mm(5),
    threadLength: mm(100),
    headHeight: mm(30),
    headWidth: mm(75),
    bore: 0,
  },
  stud: { diameter: mm(48), length: mm(300), pitch: mm(5), threadLength: mm(90), bore: 0 },
  flange: {
    od: mm(285),
    bore: mm(102),
    thickness: mm(32),
    hubDiameter: mm(146),
    neckDiameter: mm(114),
    height: mm(86),
  },
  forging: { diameter: mm(400), bore: mm(150), height: mm(120) },
} as const;

export type PartKind = keyof typeof PARTS;

const V = { bevel: 30, rootGap: mm(3), rootFace: mm(2) };
const SURFACE = { capShape: 'round', capHeight: mm(2), rootHeight: mm(1), hiLo: 0, haz: mm(10) };
const U = { bevel: 8, radius: mm(6), rootGap: mm(2), rootFace: mm(2) };
const DOUBLE = { grooveDepth: mm(9) };

/** Every weld preparation with its fields and first values. `on`: what it joins. */
export const WELDS = {
  'single-v': { ...V, ...SURFACE },
  'double-v': { ...V, bevelBack: 30, ...DOUBLE, ...SURFACE },
  'single-bevel': { ...V, bevel: 45, ...SURFACE },
  k: { ...V, bevel: 45, bevelBack: 45, ...DOUBLE, ...SURFACE },
  'single-u': { ...U, ...SURFACE },
  'double-u': { ...U, radius: mm(4), ...DOUBLE, ...SURFACE },
  'single-j': { ...U, bevel: 15, ...SURFACE },
  'double-j': { ...U, bevel: 15, radius: mm(4), ...DOUBLE, ...SURFACE },
  square: { rootGap: mm(2), ...SURFACE },
  'narrow-gap': { bevel: 2, radius: mm(3), rootGap: mm(4), rootFace: mm(2), ...SURFACE },
  fillet: { legLeft: mm(8), legRight: mm(8), rootGap: 0, haz: mm(10) },
  'corner-single': {
    bevel: 45,
    rootGap: mm(3),
    rootFace: mm(2),
    legLeft: mm(4),
    legRight: mm(6),
    haz: mm(10),
  },
  'corner-double': {
    bevel: 45,
    bevelBack: 45,
    rootGap: mm(3),
    rootFace: mm(2),
    grooveDepth: mm(9),
    legLeft: mm(6),
    legRight: mm(6),
    haz: mm(10),
  },
} as const;

export type WeldKind = keyof typeof WELDS;

const CORNER: WeldKind[] = ['fillet', 'corner-single', 'corner-double'];
const BUTT = (Object.keys(WELDS) as WeldKind[]).filter((k) => !CORNER.includes(k));

/** Weld preparations that fit a component. Empty: a part without a weld. The first one is the first choice. */
export function weldsFor(part: string): WeldKind[] {
  if (['plate', 'pipe-girth', 'pipe-long', 'counterbore', 'taper'].includes(part)) return BUTT;
  if (['t-joint', 'y-joint', 'k-joint'].includes(part)) return ['corner-double', 'corner-single', 'fillet'];
  if (part === 'lap-joint') return ['fillet'];
  if (part === 'nozzle-set-on') return ['corner-single', 'fillet'];
  if (part === 'nozzle-set-in') return ['corner-single', 'corner-double', 'fillet'];
  return [];
}
