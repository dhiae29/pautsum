import { z } from 'zod';
import { CHOICES, LIMITS, type ChoiceField, type Field } from './fields.ts';
import { probeSchema, wedgeSchema, type Probe, type Wedge } from './library/records.ts';

const mm = (v: number) => v / 1000;
const number = (field: Field) => {
  const [min, max] = LIMITS[field];
  return z.number().min(min).max(max);
};
const whole = (field: Field) => number(field).int();

export const MOST_DEAD = 64;

/** One set-up: a probe, its wedge, where it stands and what its beams do. Every group holds every number. */
export const groupSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    probe: probeSchema.nullable(),
    wedge: wedgeSchema.nullable(),
    kind: z.enum(CHOICES['group.kind']),
    wave: z.enum(CHOICES['group.wave']),
    /** Files made before the scan along the weld do not have it. */
    look: z.enum(CHOICES['group.look']).default('across'),
    scan: z.enum(CHOICES['group.scan']).default('square'),
    lateral: z.enum(CHOICES['group.lateral']).default('shown'),
    /** Files made before these ways of imaging do not have the next six. */
    receive: z.enum(CHOICES['group.receive']).default('fixed'),
    method: z.enum(CHOICES['group.method']).default('tfm'),
    envelope: z.enum(CHOICES['group.envelope']).default('on'),
    surface: z.enum(CHOICES['group.surface']).default('typed'),
    leanOff: number('group.leanOff').default(0),
    heightOff: number('group.heightOff').default(0),
    face: z.enum(CHOICES['group.face']),
    side: z.enum(CHOICES['group.side']),
    /** From the weld centre to the front of the wedge, along the surface. For pairs: to the middle of the pair. */
    offset: number('group.offset'),
    /** How far the probe is moved back from there while scanning. */
    travel: number('group.travel'),
    skew: number('group.skew'),
    /** Turned by the elements of a matrix probe. Files made before it do not have it. */
    steer: number('group.steer').default(0),
    first: whole('group.first'),
    active: whole('group.active'),
    step: whole('group.step'),
    angle: number('group.angle'),
    angleFrom: number('group.angleFrom'),
    angleTo: number('group.angleTo'),
    angleStep: number('group.angleStep'),
    focusOn: z.enum(CHOICES['group.focusOn']),
    focus: number('group.focus'),
    focusTilt: number('group.focusTilt'),
    legFrom: whole('group.legFrom'),
    legTo: whole('group.legTo'),
    pcs: number('group.pcs'),
    depth: number('group.depth'),
    /** Files made before the zonal scan do not have these three. */
    zoneHeight: number('group.zoneHeight').default(mm(3)),
    zoneTilt: number('group.zoneTilt').default(0),
    zoneGate: number('group.zoneGate').default(mm(3)),
    gain: number('group.gain'),
    gateAFrom: number('group.gateAFrom'),
    gateATo: number('group.gateATo'),
    gateALevel: number('group.gateALevel'),
    gateBFrom: number('group.gateBFrom'),
    gateBTo: number('group.gateBTo'),
    gateBLevel: number('group.gateBLevel'),
    gateIFrom: number('group.gateIFrom'),
    gateITo: number('group.gateITo'),
    gateILevel: number('group.gateILevel'),
    paths: z.enum(CHOICES['group.paths']),
    frameLeft: number('group.frameLeft'),
    frameRight: number('group.frameRight'),
    frameTop: number('group.frameTop'),
    frameBottom: number('group.frameBottom'),
    pixel: number('group.pixel'),
    apodisation: z.enum(CHOICES['group.apodisation']),
    /** Numbers of the elements that do not work, in order. */
    dead: z.array(whole('group.first')).max(MOST_DEAD),
    pulseWidth: number('group.pulseWidth'),
    highPass: number('group.highPass'),
    lowPass: number('group.lowPass'),
    rectify: z.enum(CHOICES['group.rectify']),
    /** Sound path on the screen, one way, from the surface. */
    range: number('group.range'),
  })
  .superRefine((g, ctx) => {
    const refuse = (path: string, message: GroupReason) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    const elements = g.probe?.elements ?? null;
    if (firesElements(g) && elements !== null && g.first + g.active - 1 > elements)
      refuse('active', 'apertureTooLarge');
    if (g.angleFrom > g.angleTo) refuse('angleTo', 'anglesSwapped');
    if ((g.angleTo - g.angleFrom) / g.angleStep > MOST_BEAMS) refuse('angleStep', 'tooManyBeams');
    if (g.highPass && g.lowPass && g.highPass >= g.lowPass) refuse('lowPass', 'filterSwapped');
    if (g.legFrom > g.legTo) refuse('legTo', 'legsSwapped');
    if (g.kind !== 'tfm') return;
    if (g.active > MOST_TFM) refuse('active', 'tooManyElements');
    if (g.frameRight - g.frameLeft < mm(1)) refuse('frameRight', 'frameSwapped');
    if (g.frameBottom - g.frameTop < mm(1)) refuse('frameBottom', 'frameSwapped');
    if (((g.frameRight - g.frameLeft) / g.pixel) * ((g.frameBottom - g.frameTop) / g.pixel) > MOST_PIXELS)
      refuse('pixel', 'tooManyPixels');
  });

export const MOST_GROUPS = 8;
export const MOST_BEAMS = 200;
/** TFM: every element is heard by every other one, so the work grows with the square. */
export const MOST_TFM = 128;
export const MOST_PIXELS = 1.1e6;
export type GroupReason =
  | 'apertureTooLarge'
  | 'anglesSwapped'
  | 'tooManyBeams'
  | 'legsSwapped'
  | 'filterSwapped'
  | 'tooManyElements'
  | 'frameSwapped'
  | 'tooManyPixels';
export type Group = z.infer<typeof groupSchema>;
export type GroupKind = Group['kind'];

/** These steer with several elements. The others use one fixed beam. */
export const isArray = (kind: GroupKind) =>
  ['sector', 'linear', 'compound', 'zonal', 'single'].includes(kind);
/** These need a probe with several elements. */
/** Does the probe focus at every depth while it listens (DDF)? */
export const focusesDeep = (g: Pick<Group, 'kind' | 'receive'>) =>
  g.receive === 'depth' && g.kind !== 'zonal' && isArray(g.kind);
/** Can the elements turn the beam to the side? Only the rows of a matrix probe can, one law for each beam. */
export const canSkewBeam = (g: Group) =>
  isArray(g.kind) &&
  g.kind !== 'zonal' &&
  !focusesDeep(g) &&
  !(g.scan === 'beam' && canScanBeam(g.kind)) &&
  (g.probe?.kind === 'matrix' || g.probe?.kind === 'dual-matrix');
export const usesElements = (kind: GroupKind) => isArray(kind) || kind === 'tfm';
/** Two probes that face each other across the weld. */
export const isPair = (kind: GroupKind) => kind === 'tofd' || kind === 'pitch-catch';
/** Two probes with a place of their own. */
export const hasTwo = (kind: GroupKind) => isPair(kind) || kind === 'tandem' || kind === 'through';
/** Can the scan go the way the beam points? */
export const canScanBeam = (kind: GroupKind) => isPair(kind) || kind === 'conventional' || kind === 'single';
/** Does this group fire chosen elements of an array? TOFD and pitch-catch can do it with two arrays. */
export const firesElements = (g: Pick<Group, 'kind' | 'probe'>) =>
  usesElements(g.kind) || (isPair(g.kind) && hasArray(g.probe));
/** Can the technique use this probe? Another one would change the technique. */
export const suits = (kind: GroupKind, probe: Probe) =>
  usesElements(kind)
    ? hasArray(probe)
    : hasArray(probe)
      ? isPair(kind) && ['linear', 'matrix'].includes(probe.kind)
      : kind === 'tofd'
        ? probe.kind !== 'dual'
        : probe.kind !== 'tofd';
const hasArray = (probe: Probe | null) => !!probe && probe.elements !== null;

/** First values are ours, for a first look. They are not from a standard. */
export const START: Omit<Group, 'name' | 'probe' | 'wedge' | 'kind' | 'wave'> = {
  look: 'across',
  scan: 'square',
  lateral: 'shown',
  face: 'top',
  side: 'before',
  offset: mm(15),
  travel: 0,
  skew: 0,
  steer: 0,
  first: 1,
  active: 16,
  step: 1,
  angle: 60,
  angleFrom: 45,
  angleTo: 70,
  angleStep: 1,
  focusOn: 'none',
  focus: mm(30),
  focusTilt: 90,
  legFrom: 1,
  legTo: 2,
  pcs: mm(58),
  depth: mm(10),
  receive: 'fixed',
  method: 'tfm',
  envelope: 'on',
  surface: 'typed',
  leanOff: 0,
  heightOff: 0,
  zoneHeight: mm(3),
  zoneTilt: 0,
  zoneGate: mm(3),
  gain: 0,
  gateAFrom: mm(5),
  gateATo: mm(60),
  gateALevel: 40,
  gateBFrom: 0,
  gateBTo: 0,
  gateBLevel: 40,
  gateIFrom: 0,
  gateITo: 0,
  gateILevel: 40,
  paths: 'TT-T',
  frameLeft: mm(-20),
  frameRight: mm(20),
  frameTop: 0,
  frameBottom: mm(20),
  pixel: mm(0.2),
  apodisation: 'none',
  dead: [],
  pulseWidth: 0,
  highPass: 0,
  lowPass: 0,
  rectify: 'full',
  range: 0,
};

/** Another probe. The technique and the aperture follow when the old ones are not possible with it. */
export function withProbe(group: Group, probe: Probe | null): Group {
  const next = { ...group, probe };
  if (!probe) return next;
  if (probe.kind === 'tofd' && !isPair(group.kind)) next.kind = 'tofd';
  else if (probe.elements === null && usesElements(group.kind)) next.kind = 'conventional';
  else if (hasArray(probe) && ['conventional', 'through', 'surface'].includes(group.kind))
    next.kind = 'sector';
  if (next.kind === 'tofd') next.wave = 'L';
  if (probe.elements !== null) {
    next.first = Math.min(group.first, probe.elements);
    next.active = Math.min(group.active, probe.elements - next.first + 1);
  }
  return next;
}

/** Another wedge. The wave and the nominal angle come with it. */
export function withWedge(group: Group, wedge: Wedge | null): Group {
  if (!wedge) return { ...group, wedge };
  const wave = group.kind === 'tofd' ? 'L' : (wedge.wave ?? group.wave);
  return { ...group, wedge, wave, angle: wedge.nominal ?? group.angle };
}

/** Another technique, with the wave that it needs. TFM starts with all elements, 64 at most. */
export const withKind = (group: Group, kind: GroupKind): Group => ({
  ...group,
  kind,
  wave: kind === 'tofd' ? 'L' : group.wave,
  ...(kind === 'tfm' && group.kind !== 'tfm'
    ? { first: 1, active: Math.min(64, group.probe?.elements ?? 64), skew: 0, steer: 0 }
    : {}),
});

export function newGroup(name: string, probe: Probe | null = null, wedge: Wedge | null = null): Group {
  const kind = !probe || hasArray(probe) ? 'sector' : 'conventional';
  return withWedge(withProbe({ name, ...START, kind, wave: 'T', probe, wedge: null }, probe), wedge);
}

/** Gain and gates of a group. Gate I finds a first echo; A and B then count from there. */
export const GATE_FIELDS: Field[] = [
  'group.gain',
  'group.gateAFrom',
  'group.gateATo',
  'group.gateALevel',
  'group.gateBFrom',
  'group.gateBTo',
  'group.gateBLevel',
  'group.gateIFrom',
  'group.gateITo',
  'group.gateILevel',
];

/** The gates this group shows. In a zonal scan every beam has a gate round its own zone, so only its level is asked. */
export const gateFields = (g: Group): Field[] =>
  g.kind === 'zonal' ? ['group.gain', 'group.gateALevel'] : GATE_FIELDS;

/** Pulser and receiver of a group. TFM records everything and shows no A-scan of its own. */
export const pulserFields = (g: Group): (Field | ChoiceField)[] => [
  'group.pulseWidth',
  'group.highPass',
  'group.lowPass',
  // TOFD is always shown as the wave itself.
  ...(g.kind === 'tfm' || g.kind === 'tofd' ? [] : (['group.rectify'] as const)),
  ...(g.kind === 'tfm' ? [] : (['group.range'] as const)),
];

/** The fields that mean something for this group, in the order of the screen. */
export function groupFields(g: Group): (Field | ChoiceField)[] {
  const array: (Field | ChoiceField)[] = ['group.first', 'group.active'];
  const phased = isPair(g.kind) && firesElements(g);
  const fixed = !phased && g.wedge !== null && g.wedge.angle !== null && g.wedge.velocity !== null;
  const own: Record<GroupKind, (Field | ChoiceField)[]> = {
    sector: [...array, 'group.angleFrom', 'group.angleTo', 'group.angleStep'],
    linear: [...array, 'group.step', 'group.angle'],
    compound: [...array, 'group.angleFrom', 'group.angleTo', 'group.angleStep'],
    single: [...array, 'group.angle', 'group.travel'],
    conventional: [...(fixed ? [] : (['group.angle'] as const)), 'group.travel', 'group.skew'],
    through: fixed ? [] : ['group.angle'],
    // It runs along the surface: no angle to choose.
    surface: [],
    tofd: [...(phased ? array : []), 'group.pcs', ...(fixed ? [] : (['group.angle'] as const))],
    'pitch-catch': [...(phased ? array : []), 'group.pcs', ...(fixed ? [] : (['group.angle'] as const))],
    zonal: [
      'group.active',
      'group.zoneHeight',
      'group.zoneTilt',
      'group.zoneGate',
      'group.angleFrom',
      'group.angleTo',
    ],
    tandem: ['group.depth', ...(fixed ? [] : (['group.angle'] as const))],
    tfm: [
      ...array,
      'group.method',
      ...(g.method === 'pwi' ? (['group.angleFrom', 'group.angleTo', 'group.angleStep'] as const) : []),
      'group.paths',
      'group.frameLeft',
      'group.frameRight',
      'group.frameTop',
      'group.frameBottom',
      'group.pixel',
      'group.envelope',
      // A phase has no gain.
      ...(g.method === 'pci' ? [] : (['group.gain'] as const)),
      ...(g.wedge ? (['group.leanOff', 'group.heightOff', 'group.surface'] as const) : []),
    ],
  };
  // A scan the way of the beam moves the probe by itself.
  const still = g.scan === 'beam' && canScanBeam(g.kind);
  const fields: (Field | ChoiceField)[] = [
    'group.kind',
    ...(g.kind === 'tofd' || g.kind === 'tfm' ? [] : (['group.wave'] as const)),
    ...(isPair(g.kind) || ['tandem', 'tfm', 'zonal'].includes(g.kind) ? [] : (['group.look'] as const)),
    ...(canScanBeam(g.kind) ? (['group.scan'] as const) : []),
    ...(g.kind === 'tofd' ? (['group.lateral'] as const) : []),
    'group.face',
    ...(isPair(g.kind) ? [] : (['group.side'] as const)),
    ...(g.kind === 'tandem' ? [] : (['group.offset'] as const)),
    ...own[g.kind],
    ...(g.kind === 'zonal' ? (['group.apodisation'] as const) : []),
    ...(isArray(g.kind) && g.kind !== 'zonal'
      ? ([
          'group.focusOn',
          ...(g.focusOn === 'none' ? [] : (['group.focus'] as const)),
          ...(g.focusOn === 'plane' ? (['group.focusTilt'] as const) : []),
          'group.receive',
          'group.apodisation',
          'group.skew',
          ...(canSkewBeam(g) ? (['group.steer'] as const) : []),
        ] as const)
      : []),
    ...(hasTwo(g.kind) || g.kind === 'tfm' || g.kind === 'surface'
      ? []
      : g.kind === 'zonal'
        ? (['group.legTo'] as const)
        : (['group.legFrom', 'group.legTo'] as const)),
  ];
  return still ? fields.filter((f) => f !== 'group.travel') : fields;
}

/** "3, 17-19" as numbers in order, each once. null: something else, or a number the probe does not have. */
export function readElements(typed: string, most: number): number[] | null {
  const found = new Set<number>();
  for (const part of typed.split(/[\s,;]+/).filter(Boolean)) {
    const m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(part);
    const [from, to] = [Number(m?.[1]), Number(m?.[2] ?? m?.[1])];
    if (!m || from < 1 || to < from || to > most) return null;
    for (let i = from; i <= to; i++) found.add(i);
  }
  return found.size > MOST_DEAD ? null : [...found].sort((a, b) => a - b);
}
