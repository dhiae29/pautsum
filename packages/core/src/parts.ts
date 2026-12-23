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
  elbow: {
    od: mm(219.1),
    thickness: mm(12.7),
    width: mm(200),
    bendRadius: mm(305),
    bendSide: 'outside',
  },
  reducer: {
    od: mm(219.1),
    thickness: mm(12.7),
    width: mm(300),
    od2: mm(168.3),
    reducerStart: mm(25),
    reducerLength: mm(60),
  },
  tee: {
    od: mm(219.1),
    thickness: mm(12.7),
    thickness2: mm(16),
    width: mm(240),
    neckLength: mm(50),
    crotchRadius: mm(20),
  },
  head: {
    od: mm(1000),
    thickness: mm(20),
    width: mm(300),
    straightFlange: mm(40),
    knuckleRadius: mm(170),
    crownRadius: mm(900),
  },
  'plain-plate': { thickness: mm(10), width: mm(200) },
  'plain-pipe': { od: mm(219.1), thickness: mm(10), width: mm(200) },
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
  'edge-joint': { thickness: mm(6), thickness2: mm(6), width: mm(100) },
  'flange-slip-on': {
    od: mm(114.3),
    thickness: mm(8.6),
    width: mm(200),
    flangeOd: mm(230),
    hubDiameter: mm(135),
    height: mm(40),
    flangeThickness: mm(24),
    setback: mm(10),
  },
  'flange-socket': {
    od: mm(60.3),
    thickness: mm(5.5),
    width: mm(160),
    flangeOd: mm(165),
    hubDiameter: mm(84),
    height: mm(45),
    flangeThickness: mm(22),
    socketDepth: mm(18),
    socketGap: mm(2),
  },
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
/** What any butt weld can have beside its own preparation: nothing of it at first. */
export const EXTRAS = {
  peaking: 0,
  buttering: 0,
  backing: 0,
  backingWidth: mm(40),
  repairDepth: 0,
  repairWidth: mm(16),
  repairOffset: 0,
} as const;
/** Fields of a weld that say nothing, because there is no strip, no buttering, no repair or no angle. */
export function idleFields(weld: object): string[] {
  const w = weld as Record<string, number>;
  return [
    ...(w.peaking ? [] : ['peaking']),
    ...(w.buttering ? [] : ['buttering']),
    ...(w.backing ? [] : ['backing', 'backingWidth']),
    ...(w.repairDepth ? [] : ['repairDepth', 'repairWidth', 'repairOffset']),
  ].map((k) => `weld.${k}`);
}
const SURFACE = {
  capShape: 'round',
  capHeight: mm(2),
  rootHeight: mm(1),
  hiLo: 0,
  haz: mm(10),
  ...EXTRAS,
} as const;
const U = { bevel: 8, radius: mm(6), rootGap: mm(2), rootFace: mm(2) };
const DOUBLE = { grooveDepth: mm(9) };

/** Every weld preparation with its fields and first values. `on`: what it joins. */
export const WELDS = {
  'single-v': { ...V, ...SURFACE },
  'compound-v': { ...V, bevel: 37.5, breakHeight: mm(10), bevelTop: 10, ...SURFACE },
  'double-v': { ...V, bevelBack: 30, ...DOUBLE, ...SURFACE },
  'single-bevel': { ...V, bevel: 45, ...SURFACE },
  k: { ...V, bevel: 45, bevelBack: 45, ...DOUBLE, ...SURFACE },
  'single-u': { ...U, ...SURFACE },
  'double-u': { ...U, radius: mm(4), ...DOUBLE, ...SURFACE },
  'single-j': { ...U, bevel: 15, ...SURFACE },
  'double-j': { ...U, bevel: 15, radius: mm(4), ...DOUBLE, ...SURFACE },
  square: { rootGap: mm(2), ...SURFACE },
  'narrow-gap': { bevel: 2, radius: mm(3), rootGap: mm(4), rootFace: mm(2), ...SURFACE },
  'flare-v': { radius: mm(12), fillDepth: mm(9), rootGap: 0, haz: mm(10) },
  'flare-bevel': { radius: mm(12), fillDepth: mm(9), rootGap: 0, haz: mm(10) },
  edge: { capHeight: mm(3), rootGap: 0, haz: mm(10) },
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

const FLARE: WeldKind[] = ['flare-v', 'flare-bevel'];
const BUTT = (Object.keys(WELDS) as WeldKind[]).filter((k) => 'capShape' in WELDS[k]);

/** Weld preparations that fit a component. Empty: a part without a weld. The first one is the first choice. */
export function weldsFor(part: string): WeldKind[] {
  if (part === 'plate') return [...BUTT, ...FLARE];
  if (['pipe-girth', 'pipe-long', 'counterbore', 'taper', 'elbow', 'reducer', 'tee', 'head'].includes(part))
    return BUTT;
  if (part === 'edge-joint') return ['edge'];
  if (['flange-slip-on', 'flange-socket'].includes(part)) return ['fillet'];
  if (['t-joint', 'y-joint', 'k-joint'].includes(part)) return ['corner-double', 'corner-single', 'fillet'];
  if (part === 'lap-joint') return ['fillet'];
  if (part === 'nozzle-set-on') return ['corner-single', 'fillet'];
  if (part === 'nozzle-set-in') return ['corner-single', 'corner-double', 'fillet'];
  return [];
}
