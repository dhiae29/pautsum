import {
  canLookAlong,
  firesElements,
  canSkewBeam,
  hasTwo,
  inSeen,
  isArray,
  isPair,
  needsFlat,
  seenBy,
  sectionOf,
  usesElements,
  type Edge,
  type Field,
  type Group,
  type Material,
  type Point,
  type Project,
  type Section,
} from '@ultrasim/core';
import { delaysFrom, flatDelays, throughSurface, type Aim, type Element } from './law.ts';
import { root } from '../paths.ts';
import {
  flatBetween,
  levelBetween,
  nearestTo,
  standAt,
  surfaceOf,
  type Stand,
  type Surface,
} from '../surface.ts';
import { surfaceSpeed } from '../scatter.ts';
import { metalOf, trace, type Leg } from '../trace.ts';
import { waysTo, offSquare, zonesOf, type Zone } from './zones.ts';
import { DEG, ONE_WAY_SPREAD, refract, spread, type Wave } from '../waves.ts';

export interface Beam {
  /** In the part, degrees from the normal of the surface. Positive: towards the weld. */
  angle: number;
  /** First and last active element, counted from 1. null: a single element. */
  elements: [number, number] | null;
  /** Middle of the active elements, and the place where the beam enters the part. */
  from: Point;
  entry: Point;
  /** Place of the entry along the surface. */
  s: number;
  /** From `from` to `entry`, metres. */
  wedgePath: number;
  /** Place of the reference point of the wedge along the surface, and +1 when it looks towards larger s. */
  stand: number;
  way: 1 | -1;
  /** Size of the active elements as seen along the beam in the part, metres. null: not known. */
  size: number | null;
  /** Distance of the focus along the beam from the entry, metres. null: not focused. */
  focus: number | null;
  legs: Leg[];
  /** Way to the side in the wedge, when the elements turn the beam: how far beside the probe it enters. */
  aside?: number;
  /** The surface it stands on, when that is not the one of the group. */
  face?: Group['face'];
  /** Zonal scan: the piece of the fusion face this beam looks after, the way to it and the angle it is met at. */
  zone?: Zone & { path: number; off: number };
  /** The probe cannot stand between the beam before this one and here: what lies between them is not scanned. */
  afterGap?: true;
}

/** The probe and its wedge as they stand on the part. */
export interface Shape {
  /** Outline of the wedge, or of a probe without one. */
  body: Point[];
  elements: Point[];
  /** Place along the surface of the front and the back. */
  front: number;
  back: number;
  /** +1: looks towards larger s. */
  way: 1 | -1;
}

export type Trouble =
  | { code: 'noProbe' | 'noFace' | 'noSpeed' | 'overCap' | 'skewOnCurve' | 'exitOutside' | 'exitPoint' }
  /** Places left out: the side or the surface cannot be reached, or something stands in the way. */
  | { code: 'noAccess' | 'obstructed' }
  /** Numbers of the probe or wedge that the beams need. */
  | { code: 'needs'; fields: Field[] }
  /** Angles that this wedge cannot make. */
  | { code: 'noWave'; count: number }
  | { code: 'zoneOutside' }
  /** Zones without a beam: no way from the array to them, or no fusion face at all (0). */
  | { code: 'zoneFar'; count: number }
  /** Zones that are met more than a degree beside the angle that was asked for. */
  | { code: 'zoneOff'; count: number; worst: number }
  /** This part cannot be looked at along its weld, or scanned the way of the beam. */
  | { code: 'notAlong' }
  /** This technique, side or turned beam is not worked out for a part with a clad. */
  | { code: 'clad' };

export interface GroupPlan {
  wave: Wave;
  /** Speed of that wave in the part. */
  c: number;
  wavelength: number;
  shapes: Shape[];
  /** Beams in order. What lies between two neighbours is scanned too, when they are close enough. */
  beams: Beam[];
  /** True when the beams are places of one moving probe. */
  moves: boolean;
  /** Pairs only: the cone of each probe, -6 dB one way, degrees from the normal. */
  cone: { low: number; high: number } | null;
  /** Tandem only: place on the fusion face. */
  zone: Point | null;
  /** TFM only: where the reference point of the probe stands. It has no beams. */
  stand: Pick<Beam, 'stand' | 'way'> | null;
  trouble: Trouble[];
}

/** A place on a beam: which one, on which leg, and how far the sound has come since it entered the part. */
export interface BeamPlace {
  beam: number;
  leg: number;
  /** Metres along the beam, one way. */
  path: number;
  /** Seconds, one way: each leg at the speed of its own wave. null: a speed is missing. */
  time: number | null;
}

/** The beam nearest to a point, not further than `room`. Where the chosen beam is near enough too, it is that one. */
export function readBeam(
  plan: GroupPlan,
  { cL, cT }: { cL: number | null; cT: number | null },
  [x, z]: Point,
  room: number,
  chosen: number,
): BeamPlace | null {
  let best: BeamPlace | null = null;
  let least = Infinity;
  plan.beams.forEach(({ legs }, beam) => {
    let path = 0;
    let time: number | null = 0;
    legs.forEach(({ a, b, wave, length }, leg) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      const away = Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z);
      const c = wave === 'L' ? cL : cT;
      const rank = beam === chosen ? away - room : away;
      if (away <= room && rank < least) {
        least = rank;
        best = {
          beam,
          leg,
          path: path + t * length,
          time: time === null || !c ? null : time + (t * length) / c,
        };
      }
      path += length;
      time = time === null || !c ? null : time + length / c;
    });
  });
  return best;
}

export interface Frame {
  surface: Surface;
  /** Place of the reference point of the wedge. */
  s: number;
  way: 1 | -1;
  skew: number;
  stand: Stand;
}

/** A point of the probe plane, x forwards and h up, on the drawing. */
export const place = ({ stand: { p, ahead, into }, way, skew }: Frame, [x, h]: Element): Point => {
  const along = x * way * Math.cos(skew * DEG);
  return [p[0] + along * ahead[0] - h * into[0], p[1] + along * ahead[1] - h * into[1]];
};

/** Middles of the elements in the probe plane, and the size of one. */
export interface Row {
  /** Numbers that are not known. When there are any, the rest means nothing. */
  needs: Field[];
  at: Element[];
  pitch: number;
  size: number | null;
}
export function elementsOf({ probe, wedge }: Group): Row {
  if (!probe) return { needs: ['probe.frequency'], at: [], pitch: 0, size: null };
  const needs: Field[] = [];
  const num = (v: number | null, f: Field) => {
    if (v === null) needs.push(f);
    return v ?? 0;
  };
  const array = probe.elements !== null;
  const n = probe.elements ?? 1;
  const pitch = array ? num(probe.pitch, 'probe.pitch') : 0;
  const size = array ? pitch : (probe.diameter ?? probe.length);
  let [a, h, x0] = [0, 0, 0];
  if (wedge) {
    num(wedge.velocity, 'wedge.velocity');
    a = num(wedge.angle, 'wedge.angle');
    h = num(wedge.height, 'wedge.height');
    num(wedge.front, 'wedge.front');
    if (wedge.reference === 'centre') x0 = -(n - 1) / 2;
  } else {
    // On the part itself: the front edge of the probe is the reference, the elements lie behind it.
    x0 = -(n - 0.5);
    if (!array) x0 = 0;
  }
  const behind = !wedge && !array ? -(size ?? 0) / 2 : 0;
  const at = Array.from({ length: n }, (_, i): Element => {
    const d = (i + x0) * pitch;
    return [behind + d * Math.cos(a * DEG), h + d * Math.sin(a * DEG)];
  });
  return { needs, at, pitch, size };
}

const shapeOf = (g: Group, frame: Frame, at: Element[], width: number): Shape => {
  const front = g.wedge?.front ?? 0;
  const xs = at.map(([x]) => x);
  const hs = at.map(([, h]) => h);
  const back = g.wedge?.length != null ? front - g.wedge.length : Math.min(...xs) - width;
  const top = g.wedge
    ? (g.wedge.tall ?? Math.max(...hs) + Math.max(width, 2e-3))
    : Math.max(2e-3, (front - back) / 2);
  const first = at[0] as Element;
  const last = at.at(-1) as Element;
  // The face under the elements follows them, so that a wedge looks like a wedge.
  const slope = g.wedge ? (g.wedge.angle ?? 0) * DEG : 0;
  const under: Element[] =
    g.wedge && slope > 0.02
      ? [
          [back, Math.max(0, first[1] - (first[0] - back) * Math.tan(slope))],
          [
            Math.min(front, last[0] + width * Math.cos(slope)),
            Math.min(top, last[1] + width * Math.sin(slope)),
          ],
          [front, Math.min(top, last[1] + width * Math.sin(slope))],
        ]
      : [
          [back, top],
          [front, top],
        ];
  const cos = Math.cos(frame.skew * DEG);
  const ends = [frame.s + frame.way * front * cos, frame.s + frame.way * back * cos];
  return {
    body: [...under, [front, 0] as const, [back, 0] as const].map((e) => place(frame, e)),
    elements: at.map((e) => place(frame, e)),
    front: ends[0] as number,
    back: ends[1] as number,
    way: frame.way,
  };
};

/** The speeds of a material, when the beam can use it. */
const speeds = (m: Material, wave: Wave) =>
  (wave === 'L' ? m.cL : m.cT) === null ? null : { cL: m.cL ?? Infinity, cT: m.cT ?? 0 };

interface Source {
  frame: Frame;
  /** Middle of the active elements in the probe plane. */
  middle: Element;
  elements: Beam['elements'];
  /** Length of the active elements. */
  aperture: number | null;
}

interface Setting {
  group: Group;
  section: Section;
  surface: Surface;
  wave: Wave;
  cL: number;
  cT: number;
  c: number;
  /** Speed in the wedge. Without one: that of the part, and no way through it. */
  c1: number;
  clad: Project['clad'];
}

/** The legs of a ray that leaves the surface at an angle. */
function legsFrom(
  { section, group, wave, c, cL, cT, clad }: Setting,
  at: Stand,
  way: 1 | -1,
  skew: number,
  angle: number,
) {
  const sin = Math.sin(angle * DEG);
  const [along, deep] = [sin * Math.cos(skew * DEG) * way, Math.cos(angle * DEG)];
  const n = Math.hypot(along, deep);
  return trace(metalOf(section), {
    from: at.p,
    dir: [(along * at.ahead[0] + deep * at.into[0]) / n, (along * at.ahead[1] + deep * at.into[1]) / n],
    wave,
    cL,
    cT,
    across: (sin * Math.sin(skew * DEG)) / c,
    clad,
    legs: isPair(group.kind) || group.kind === 'through' ? 1 : group.legTo,
  });
}

/** One beam at an angle in the part. null: this wedge cannot make it. */
function beamOf(set: Setting, src: Source, angle: number): Beam | null {
  const { group, surface, c, c1 } = set;
  const { frame, middle, elements, aperture } = src;
  const { way, skew } = frame;
  const inWedge = middle[1] > 1e-9 ? refract(angle, c, c1) : angle;
  if (inWedge === null) return null;
  const steer = steerOf(group);
  const from = place(frame, middle);
  const under = middle[0] + middle[1] * Math.tan(inWedge * DEG);
  // The probe stands turned by its skew. In the wedge its beam goes on turned by both.
  let s =
    frame.s + way * (Math.cos(skew * DEG) * middle[0] + Math.cos((skew + steer) * DEG) * (under - middle[0]));
  if (!flatBetween(surface, frame.s, s) && middle[1] > 1e-9 && frame.stand.radius > 0) {
    // On a curve: the place where the way from the wedge meets the normal at the right angle.
    const sin = Math.sin(inWedge * DEG);
    const miss = (v: number) => {
      const at = standAt(surface, frame.s + way * v);
      const [x, z] = [at.p[0] - from[0], at.p[1] - from[1]];
      return (way * (x * at.ahead[0] + z * at.ahead[1])) / Math.hypot(x, z) - sin;
    };
    const room = 4 * middle[1] + 4 * Math.abs(under - middle[0]);
    s = frame.s + way * root(miss, middle[0] - room, middle[0] + room);
  }
  const at = standAt(surface, s);
  const legs = legsFrom(set, at, way, skew + steer, angle);
  return {
    angle,
    elements,
    from,
    entry: at.p,
    s,
    wedgePath:
      at.radius > 0
        ? Math.hypot(at.p[0] - from[0], at.p[1] - from[1])
        : Math.hypot(under - middle[0], middle[1]),
    stand: frame.s,
    way,
    size:
      aperture === null
        ? null
        : (aperture * Math.cos((inWedge - lean(group)) * DEG) * Math.cos(angle * DEG)) /
          Math.cos(inWedge * DEG),
    focus: focusOf(group, angle, steer ? under : ((s - frame.s) * way) / Math.cos(skew * DEG)),
    legs,
    ...(steer && { aside: (under - middle[0]) * Math.sin(steer * DEG) * Math.cos(skew * DEG) }),
  };
}

/**
 * Angle of the element row in the wedge. Seen along the beam the row is W cos(steer) long, and refraction makes that
 * strip wider by cos(refracted) / cos(incident) (PHYSICS.md 3.2).
 */
const lean = (g: Group) => (g.wedge ? (g.wedge.angle ?? 0) : 0);

/** Way along the beam from the entry to the focus, metres. x: place of the entry from the reference of the wedge. */
function focusOf(g: Group, angle: number, x: number): number | null {
  if (!isArray(g.kind) || g.focusOn === 'none') return null;
  const [sin, cos] = [Math.sin(angle * DEG), Math.cos(angle * DEG)];
  const front = g.wedge?.front ?? 0;
  let way: number;
  if (g.focusOn === 'path') way = g.focus;
  else if (g.focusOn === 'depth') way = g.focus / cos;
  else if (g.focusOn === 'projection') way = (front + g.focus - x) / sin;
  else {
    // A line through the depth `focus` under the weld centre, at `focusTilt` to the surface.
    const [tx, tz] = [Math.cos(g.focusTilt * DEG), Math.sin(g.focusTilt * DEG)];
    const far = front + g.offset - x;
    way = (far * tz - g.focus * tx) / (sin * tz - cos * tx);
  }
  return Number.isFinite(way) && way > 1e-4 ? way : null;
}

/** Angles from `from` to `to`, both included when the step fits. */
export function angles({ angleFrom, angleTo, angleStep }: Group): number[] {
  const n = Math.floor((angleTo - angleFrom) / angleStep + 1e-9);
  return Array.from({ length: n + 1 }, (_, i) => +(angleFrom + i * angleStep).toFixed(6));
}

/** The fixed angle of a single probe: worked out from its wedge when that is known, else the typed one. */
export function fixedAngle(g: Group, c: number): number | null {
  const { wedge } = g;
  // An array is steered to its angle.
  if (firesElements(g)) return g.angle;
  return wedge?.angle != null && wedge.velocity != null ? refract(wedge.angle, wedge.velocity, c) : g.angle;
}

/** Distance between two places of a moving probe on the screen. Between them everything is scanned as well. */
const MOVE = 2e-3;

/** How far a matrix probe turns its beam to the side by its elements, degrees. */
export const steerOf = (g: Group) => (canSkewBeam(g) ? g.steer : 0);
/** Pairs and tandems stand square to the weld. */
export const skewOf = (g: Group) => (hasTwo(g.kind) || g.kind === 'tfm' || g.kind === 'zonal' ? 0 : g.skew);

function settingOf(project: Project, group: Group): Setting | null {
  const both = speeds(project.material, group.wave);
  const section = sectionOf(project);
  const surface = surfaceOf(section, group.face);
  if (!both || !surface) return null;
  const c = group.wave === 'L' ? both.cL : both.cT;
  const { clad } = project;
  return { group, section, surface, wave: group.wave, ...both, c, c1: group.wedge?.velocity ?? c, clad };
}

/** Rays between two neighbouring beams, both included: n + 1 of them, evenly spread over place and angle. */
export function raysBetween(project: Project, group: Group, a: Beam, b: Beam, n: number): Leg[][] {
  const set = settingOf(project, group);
  if (!set) return [];
  const way = group.side === 'before' ? 1 : -1;
  return Array.from({ length: n + 1 }, (_, i) => {
    if (i === 0) return a.legs;
    if (i === n) return b.legs;
    const at = standAt(set.surface, a.s + ((b.s - a.s) * i) / n);
    return legsFrom(set, at, way, skewOf(group) + steerOf(group), a.angle + ((b.angle - a.angle) * i) / n);
  });
}

/** The beams of a zonal group on a block that has no fusion face: the same elements, angles and focus. */
export const planOnBlock = (block: Project, group: Group, beams: readonly Beam[]): GroupPlan =>
  planFree(block, group, beams);

/** On a part with a clad: beams from the side of the part, in the plane of the drawing. */
const knowsClad = (g: Group) =>
  g.face === 'top' &&
  !['tfm', 'zonal', 'tandem', 'through', 'surface'].includes(g.kind) &&
  skewOf(g) === 0 &&
  steerOf(g) === 0;

/** The beams of a group from every place where its probe can stand. */
export function planGroup(project: Project, group: Group): GroupPlan {
  if (project.clad && !knowsClad(group))
    return {
      ...planFree(project, group),
      shapes: [],
      beams: [],
      cone: null,
      zone: null,
      stand: null,
      trouble: [{ code: 'clad' }],
    };
  if (needsFlat(group)) {
    const across = inSeen(group);
    if (canLookAlong(project)) return planGroup(seenBy(project, group), across);
    return {
      ...planFree(project, across),
      shapes: [],
      beams: [],
      stand: null,
      trouble: [{ code: 'notAlong' }],
    };
  }
  const plan = planFree(project, group);
  const { sides, faces, obstructions } = project.access;
  const inWay = obstructions.filter((o) => o.face === group.face);
  const wrongFace = faces !== 'both' && ['top', 'bottom'].includes(group.face) && group.face !== faces;
  // Without a weld there are no two sides.
  const oneSide = project.weld ? sides : 'both';
  if (!wrongFace && oneSide === 'both' && !inWay.length) return plan;

  // The body of the probe, from the reference point of its wedge. Without its size only the exit point counts.
  const shape = plan.shapes[0];
  const ahead = shape ? (group.wedge?.front ?? 0) * Math.cos(skewOf(group) * DEG) : 0;
  const behind = shape ? ahead - Math.abs(shape.front - shape.back) : 0;
  const found = new Set<'noAccess' | 'obstructed'>();
  const free = ({ stand, way }: Pick<Beam, 'stand' | 'way'>) => {
    const [a, b] = [stand + way * ahead, stand + way * behind];
    const middle = (a + b) / 2;
    const [low, high] = [Math.min(a, b) - 1e-9, Math.max(a, b) + 1e-9];
    const why =
      wrongFace || (oneSide === 'before' && middle > 0) || (oneSide === 'after' && middle < 0)
        ? 'noAccess'
        : inWay.some((o) => o.from < high - 2e-9 && o.to > low + 2e-9) ||
            (!shape && inWay.some((o) => o.from <= middle && o.to >= middle))
          ? 'obstructed'
          : null;
    if (why) found.add(why);
    return !why;
  };
  if (plan.stand && !free(plan.stand)) plan.stand = null;
  const all = plan.beams;
  const good = all.map(free);
  if (hasTwo(group.kind)) {
    // One probe alone hears nothing.
    if (good.includes(false)) [plan.beams, plan.cone] = [[], null];
  } else
    plan.beams = all.flatMap((b, i): Beam[] =>
      !good[i] ? [] : i > 0 && !good[i - 1] ? [{ ...b, afterGap: true }] : [b],
    );
  for (const code of found) plan.trouble.push({ code });
  return plan;
}

function planFree(project: Project, group: Group, laws?: readonly Beam[]): GroupPlan {
  const { wave, probe, wedge } = group;
  const { material } = project;
  const bulk = (wave === 'L' ? material.cL : material.cT) ?? 0;
  // Along a surface: the creeping wave at the speed of L, the surface wave a little slower than shear.
  const c =
    group.kind === 'surface' && wave === 'T' && material.cL && material.cT
      ? surfaceSpeed({ cL: material.cL, cT: material.cT })
      : bulk;
  const plan: GroupPlan = {
    wave,
    c,
    wavelength: probe?.frequency ? c / probe.frequency : 0,
    shapes: [],
    beams: [],
    moves: false,
    cone: null,
    zone: null,
    stand: null,
    trouble: [],
  };
  const stop = (t: Trouble) => {
    plan.trouble.push(t);
    return plan;
  };
  if (!probe) return stop({ code: 'noProbe' });
  if (!speeds(material, wave)) return stop({ code: 'noSpeed' });
  const surface = surfaceOf(sectionOf(project), group.face);
  if (!surface) return stop({ code: 'noFace' });
  if (probe.frequency === null) return stop({ code: 'needs', fields: ['probe.frequency'] });

  const set = settingOf(project, group) as Setting;
  const skew = skewOf(group);
  const steered = usesElements(group.kind);
  const chosen = firesElements(group);
  const row = elementsOf(group);
  const known = row.needs.length === 0;
  if (steered && !known) return stop({ code: 'needs', fields: row.needs });
  if (steered && probe.elements === null) return stop({ code: 'needs', fields: ['probe.elements'] });

  const frameAt = (front: number, way: 1 | -1): Frame => {
    const s = front - way * (wedge?.front ?? 0) * Math.cos(skew * DEG);
    return { surface, s, way, skew, stand: standAt(surface, s) };
  };
  const way = group.side === 'before' ? 1 : -1;
  const count = known ? row.at.length : 0;
  const first = chosen ? Math.min(group.first, count) : 1;
  const active = chosen ? Math.min(group.active, count - first + 1) : count;
  /** Is the place of the crystal known? Bare probes with an angle have only an exit point (probe.ts does the same). */
  const placed = known && (wedge !== null || chosen || group.angle === 0);
  /** The active elements when the first one is `from`. */
  const aperture = (frame: Frame, from: number): Source => {
    const { at, pitch, size } = row;
    const [a, b] = [at[from - 1] as Element, at[from + active - 2] as Element];
    return {
      frame,
      middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      elements: probe.elements === null ? null : [from, from + active - 1],
      aperture: probe.elements === null ? size : active * pitch,
    };
  };
  const width = known ? (probe.elements === null ? (row.size ?? 0) / 2 : row.pitch / 2) : 0;
  const addShape = (frame: Frame) => {
    const shape = shapeOf(group, frame, row.at, width);
    plan.shapes.push(shape);
    if (!standAt(surface, shape.front).on || !standAt(surface, shape.back).on)
      if (!plan.trouble.some((t) => t.code === 'overCap')) plan.trouble.push({ code: 'overCap' });
  };
  let missed = 0;
  const push = (b: Beam | null) => void (b ? plan.beams.push(b) : missed++);

  if (steered) {
    const frame = frameAt(-way * group.offset, way);
    if ((skew !== 0 || steerOf(group) !== 0) && frame.stand.radius > 0) return stop({ code: 'skewOnCurve' });
    addShape(frame);
    if (group.kind === 'tfm') {
      plan.stand = { stand: frame.s, way };
      return plan;
    }
    const places = Math.floor((count - first + 1 - active) / group.step) + 1;
    if (laws) {
      for (const { elements, angle, focus } of laws) {
        const beam = elements && beamOf(set, aperture(frame, elements[0]), angle);
        push(beam ? { ...beam, focus } : null);
      }
    } else if (group.kind === 'zonal') zonal(frame);
    else if (group.kind === 'sector')
      for (const a of angles(group)) push(beamOf(set, aperture(frame, first), a));
    else if (group.kind === 'linear')
      for (let i = 0; i < places; i++)
        push(beamOf(set, aperture(frame, first + i * group.step), group.angle));
    else if (group.kind === 'compound') {
      // The lowest angle from the back elements, the highest from the front ones: the widest area.
      const all = angles(group);
      const room = count - first + 1 - active;
      all.forEach((a, i) =>
        push(beamOf(set, aperture(frame, first + Math.round((room * i) / Math.max(1, all.length - 1))), a)),
      );
    } else
      moving((back) => beamOf(set, aperture(frameAt(-way * (group.offset + back), way), first), group.angle));
  } else {
    if (group.kind === 'surface') return alongSurface();
    const angle = fixedAngle(group, c);
    if (angle === null) return stop({ code: 'noWave', count: 1 });
    const size = known
      ? probe.elements === null
        ? row.size
        : active * row.pitch
      : (probe.diameter ?? probe.length);
    /** A beam that enters the part at s. The wedge is put so that it does. */
    const entering = (s: number, towards: 1 | -1, shown: boolean): Beam | null => {
      let frame = frameAt(s, towards);
      if (placed) {
        const { middle } = aperture(frame, first);
        const tan = Math.tan((refract(angle, c, set.c1) ?? 0) * DEG);
        frame = { ...frame, s: s - towards * (middle[0] + middle[1] * tan) };
        frame.stand = standAt(surface, frame.s);
      }
      if (shown && known) addShape(frame);
      const src: Source = placed
        ? aperture(frame, first)
        : {
            frame: { ...frame, s, stand: standAt(surface, s) },
            middle: [0, 0],
            elements: null,
            aperture: size,
          };
      return beamOf(set, src, angle);
    };
    if (group.kind === 'conventional') {
      if (known && wedge) {
        addShape(frameAt(-way * group.offset, way));
        moving((back) => beamOf(set, aperture(frameAt(-way * (group.offset + back), way), 1), angle));
      } else if (known && !wedge && angle === 0) {
        addShape(frameAt(-way * group.offset, way));
        moving((back) => beamOf(set, aperture(frameAt(-way * (group.offset + back), way), 1), 0));
      } else {
        // The size of the wedge is not known: the typed distance is that of the exit point.
        plan.trouble.push({ code: 'exitPoint' });
        moving((back) => entering(-way * (group.offset + back), way, false));
      }
    } else if (group.kind === 'through') {
      if (known && wedge) push(entering(entryOf(frameAt(-way * group.offset, way)), way, true));
      else push(entering(-way * (group.offset + (size ?? 0) / 2), way, true));
      const sent = plan.beams[0];
      const heard = sent && opposite(sent);
      if (sent && !heard) return stop({ code: 'zoneOutside' });
      if (heard) plan.beams.push(heard);
    } else if (isPair(group.kind)) {
      const middle = -way * group.offset;
      push(entering(middle - group.pcs / 2, 1, true));
      push(entering(middle + group.pcs / 2, -1, true));
      if (size) plan.cone = coneOf(group, angle, size, plan.wavelength, set);
    } else {
      const found = tandem(set, way, angle, group.depth);
      if (!found) return stop({ code: 'zoneOutside' });
      plan.zone = found.zone;
      for (const { s, towards, legs } of found.ends) {
        const b = entering(s, towards, true);
        push(b && { ...b, legs });
      }
    }
  }
  if (missed) plan.trouble.push({ code: 'noWave', count: missed });
  const shape = plan.shapes[0];
  if (
    shape &&
    wedge &&
    plan.shapes.length === 1 &&
    plan.beams.some((b) => (b.s - shape.front) * shape.way > 1e-9) &&
    !plan.moves
  )
    plan.trouble.push({ code: 'exitOutside' });
  return plan;

  /** One beam for each zone of the fusion face, from the elements whose beam enters where it must. */
  function zonal(frame: Frame) {
    const up = group.face === 'top' ? 1 : -1;
    const flat = group.face === 'top' || group.face === 'bottom';
    const zones = flat && canLookAlong(project) ? zonesOf(set.section, way, group.zoneHeight) : [];
    const { cL, cT } = set;
    let [far, off, worst] = [zones.length ? 0 : -1, 0, 0];
    for (const zone of zones) {
      const ways = waysTo(set.section, zone, way, up, {
        tilt: group.zoneTilt,
        least: group.angleFrom,
        most: group.angleTo,
        legs: group.legTo,
        wave,
        cL,
        cT,
      });
      let found: Beam | null = null;
      for (const aim of ways) {
        const beam = steer(frame, aim, nearestTo(set.surface, (aim.legs[0] as Leg).a));
        if (!beam) continue;
        found = { ...beam, legs: beam.legs.slice(0, aim.legs.length) };
        break;
      }
      if (!found) {
        far++;
        continue;
      }
      const { legs } = found;
      const last = legs.at(-1) as Leg;
      const l = Math.hypot(last.b[0] - last.a[0], last.b[1] - last.a[1]);
      const dir: Point = [(last.b[0] - last.a[0]) / l, (last.b[1] - last.a[1]) / l];
      const met = offSquare(dir, zone.out);
      const rest = Math.hypot(zone.at[0] - last.a[0], zone.at[1] - last.a[1]);
      const path = legs.slice(0, -1).reduce((sum, leg) => sum + leg.length, rest);
      if (Math.abs(met - group.zoneTilt) > 1) [off, worst] = [off + 1, Math.max(worst, met)];
      plan.beams.push({ ...found, focus: path, zone: { ...zone, path, off: met } });
    }
    if (far) plan.trouble.push({ code: 'zoneFar', count: Math.max(0, far) });
    if (off) plan.trouble.push({ code: 'zoneOff', count: off, worst });
  }

  /** The elements whose beam enters nearest to `enter`, with the angle put right until it passes the zone. */
  function steer(frame: Frame, aim: { angle: number; legs: Leg[] }, enter: number): Beam | null {
    let best: { beam: Beam; from: number } | null = null;
    const miss = (b: Beam) => Math.abs(b.s - enter);
    for (let from = 1; from + active - 1 <= count; from++) {
      const beam = beamOf(set, aperture(frame, from), aim.angle);
      if (beam && (!best || miss(beam) < miss(best.beam))) best = { beam, from };
    }
    // Further than one element away: the array ends before the place it is needed.
    if (!best || miss(best.beam) > row.pitch) return null;
    const deep = aim.legs.reduce((sum, l) => sum + Math.abs(l.b[1] - l.a[1]), 0);
    const { from } = best;
    const target = way * enter + deep * Math.tan(aim.angle * DEG);
    const error = (angle: number) => {
      const b = beamOf(set, aperture(frame, from), angle);
      return b ? way * b.s + deep * Math.tan(angle * DEG) - target : NaN;
    };
    let [low, high] = [Math.max(0.1, aim.angle - 6), Math.min(88, aim.angle + 6)];
    if (!(error(low) * error(high) < 0)) return null;
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2;
      if (error(middle) > 0) high = middle;
      else low = middle;
    }
    return beamOf(set, aperture(frame, from), (low + high) / 2);
  }

  /** Place where the beam of this probe enters the part. */
  function entryOf(frame: Frame): number {
    const { middle } = aperture(frame, 1);
    const tan = Math.tan((refract(fixedAngle(group, c) ?? 0, c, set.c1) ?? 0) * DEG);
    return frame.s + frame.way * (middle[0] + middle[1] * tan);
  }

  /** Through-transmission: the same probe on the other side, where the first beam comes out. */
  function opposite(sent: Beam): Beam | null {
    const face = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
    const other = face[group.face];
    const there = surfaceOf(set.section, other);
    const leg = sent.legs[0];
    if (!there || !leg) return null;
    const s = nearestTo(there, leg.b);
    const at = standAt(there, s);
    if (!at.on || Math.hypot(at.p[0] - leg.b[0], at.p[1] - leg.b[1]) > 1e-4) return null;
    const l = Math.hypot(leg.b[0] - leg.a[0], leg.b[1] - leg.a[1]);
    const back: Point = [(leg.a[0] - leg.b[0]) / l, (leg.a[1] - leg.b[1]) / l];
    const along = back[0] * at.ahead[0] + back[1] * at.ahead[1];
    const towards = along < -1e-9 ? -1 : 1;
    const angle = Math.asin(Math.min(1, Math.abs(along))) / DEG;
    const ground: Setting = { ...set, surface: there };
    let frame: Frame = { surface: there, s, way: towards, skew: 0, stand: at };
    if (placed) {
      const { middle } = aperture(frame, 1);
      const tan = Math.tan((refract(angle, c, set.c1) ?? 0) * DEG);
      const own = s - towards * (middle[0] + middle[1] * tan);
      frame = { ...frame, s: own, stand: standAt(there, own) };
    }
    if (known) addShape(frame);
    const src: Source = placed
      ? aperture(frame, 1)
      : { frame, middle: [0, 0], elements: null, aperture: sent.size };
    const beam = beamOf(ground, src, angle);
    return beam && { ...beam, face: other, legs: [{ ...leg, a: leg.b, b: leg.a }] };
  }

  /** One beam along the surface, up to where it stops being level, half a metre at most. */
  function alongSurface(): GroupPlan {
    if (refract(90, c, set.c1) === null && wedge) return stop({ code: 'noWave', count: 1 });
    const front = -way * group.offset;
    if (known) addShape(frameAt(front, way));
    const on = surface as Surface;
    const start = standAt(on, front);
    let far = 0;
    while (
      far < 0.5 &&
      standAt(on, front + way * (far + 1e-3)).on &&
      levelBetween(on, front, front + way * (far + 1e-3))
    )
      far += 1e-3;
    if (!start.on || far === 0) return stop({ code: 'overCap' });
    const end = standAt(on, front + way * far);
    plan.beams.push({
      angle: 90,
      elements: null,
      from: start.p,
      entry: start.p,
      s: front,
      wedgePath: 0,
      stand: front,
      way,
      size: null,
      focus: null,
      legs: [{ a: start.p, b: end.p, wave, length: far, angle: 90, end: 'scan' } as Leg],
    });
    return plan;
  }

  function moving(at: (back: number) => Beam | null) {
    const n = group.travel > 0 ? Math.min(200, Math.max(1, Math.ceil(group.travel / MOVE))) : 0;
    plan.moves = n > 0;
    for (let i = 0; i <= n; i++) push(at(n ? (group.travel * i) / n : 0));
  }
}

/** Edges of the beam of one probe at -6 dB one way: spread in the wedge, then refracted into the part. */
function coneOf(g: Group, angle: number, size: number, wavelength: number, { c, c1 }: Setting) {
  const k = g.probe?.diameter != null ? ONE_WAY_SPREAD.round : ONE_WAY_SPREAD.line;
  const inside = g.wedge ? refract(angle, c, c1) : null;
  if (inside === null) {
    const half = spread(k, wavelength, size);
    return { low: Math.max(0, angle - half), high: Math.min(89.9, angle + half) };
  }
  const half = spread(k, (wavelength * c1) / c, size);
  return {
    low: refract(Math.max(0, inside - half), c1, c) ?? 0,
    high: refract(inside + half, c1, c) ?? 89.9,
  };
}

/** Crossing of a line at depth z with the fusion faces, nearest to the probe. */
function faceAt(fused: Edge[], z: number, way: 1 | -1): { p: Point; edge: Edge } | null {
  let best: { p: Point; edge: Edge } | null = null;
  for (const edge of fused) {
    const [a, b] = [edge.a, edge.b];
    if (Math.abs(b[1] - a[1]) < 1e-9 || (a[1] - z) * (b[1] - z) > 0) continue;
    const x = a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
    if (!best || x * way < best.p[0] * way) best = { p: [x, z], edge };
  }
  return best;
}

/**
 * Tandem: a beam that meets the fusion face at this depth, is thrown back like from a mirror, and comes up again after
 * the back wall. The two places where it passes the surface are the places of the two probes.
 */
function tandem(set: Setting, way: 1 | -1, angle: number, depth: number) {
  const { section, surface, wave, cL, cT, group } = set;
  const metal = metalOf(section);
  if (group.face !== 'top' && group.face !== 'bottom') return null;
  const up = group.face === 'top' ? 1 : -1;
  const found = section.welds.length ? faceAt(metal.fused, depth, way) : null;
  const zone: Point = found?.p ?? [0, depth];
  const tangent: Point = found
    ? [found.edge.b[0] - found.edge.a[0], found.edge.b[1] - found.edge.a[1]]
    : [0, 1];
  const l = Math.hypot(...tangent);
  const down: Point = [way * Math.sin(angle * DEG), up * Math.cos(angle * DEG)];
  const go = (dir: Point, legs: number) => trace(metal, { from: zone, dir, wave, cL, cT, legs });
  const direct = go([-down[0], -down[1]], 1);
  // Mirror at the face: the part along it stays, the part across it turns.
  const along = (down[0] * tangent[0] + down[1] * tangent[1]) / (l * l);
  const back: Point = [2 * along * tangent[0] - down[0], 2 * along * tangent[1] - down[1]];
  const skipped = go(back, 2);
  const [one, two] = [direct.at(-1), skipped.at(-1)];
  const wanted = (leg: Leg | undefined) => leg && (leg.end === 'scan' || leg.end === 'back');
  if (!one || !two || skipped.length !== 2 || !wanted(one) || !wanted(two)) return null;
  const turned = (legs: Leg[]): Leg[] => legs.map((leg) => ({ ...leg, a: leg.b, b: leg.a })).reverse();
  return {
    zone,
    ends: [
      { s: nearestTo(surface, two.b), towards: way, legs: turned(skipped) },
      { s: nearestTo(surface, one.b), towards: way, legs: turned(direct) },
    ],
  };
}

/** Firing delays of a steered beam, seconds, one for each active element. null: this beam has none. */
export function delaysOf(project: Project, group: Group, beam: Beam): number[] | null {
  if ((!isArray(group.kind) && !isPair(group.kind)) || !beam.elements) return null;
  const row = elementsOf(group);
  if (row.needs.length) return null;
  const { material } = project;
  const c = (group.wave === 'L' ? material.cL : material.cT) as number;
  const c1 = group.wedge?.velocity ?? c;
  const used = row.at.slice(beam.elements[0] - 1, beam.elements[1]);
  const section = sectionOf(project);
  const surface = surfaceOf(section, group.face) as Surface;
  const at = standAt(surface, beam.s);
  const middle: Element = [
    ((used[0] as Element)[0] + (used.at(-1) as Element)[0]) / 2,
    ((used[0] as Element)[1] + (used.at(-1) as Element)[1]) / 2,
  ];
  const inWedge = middle[1] > 1e-9 ? (refract(beam.angle, c, c1) ?? 0) : beam.angle;
  if (at.radius === 0 || middle[1] <= 1e-9) {
    const x = middle[0] + middle[1] * Math.tan(inWedge * DEG);
    const a = beam.angle * DEG;
    const focus: Element | null = beam.focus
      ? [x + beam.focus * Math.sin(a), beam.focus * Math.cos(a)]
      : null;
    return flatDelays(used, beam.angle, focus, c1, c);
  }
  const { stand: s0, way } = beam;
  const frame: Frame = { surface, s: s0, way, skew: 0, stand: standAt(surface, s0) };
  const leg = beam.legs[0] as Leg;
  const l = Math.hypot(leg.b[0] - leg.a[0], leg.b[1] - leg.a[1]);
  const along: Point = [(leg.b[0] - leg.a[0]) / l, (leg.b[1] - leg.a[1]) / l];
  const aim: Aim = beam.focus
    ? { to: [beam.entry[0] + along[0] * beam.focus, beam.entry[1] + along[1] * beam.focus] }
    : { along };
  const room = 2 * beam.wedgePath + (beam.size ?? 0) + used.length * row.pitch;
  return delaysFrom(
    used.map(
      (e) =>
        throughSurface((s) => standAt(surface, s), place(frame, e), aim, c1, c, beam.s - room, beam.s + room)
          .time,
    ),
  );
}
