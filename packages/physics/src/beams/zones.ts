import { arcOf, type Edge, type Point, type Section } from '@ultrasim/core';
import { metalOf, trace, type Leg } from '../trace.ts';
import { DEG, type Wave } from '../waves.ts';

/** A piece of the fusion face that one beam looks after. */
export interface Zone {
  /** Its middle. */
  at: Point;
  /** Depth of its upper and lower end. */
  from: number;
  to: number;
  /** Square to the face, out of the weld and towards the probe. */
  out: Point;
}

/** Place and direction on an edge, 0 to 1 along it. */
function on(e: Edge, t: number): { p: Point; along: Point } {
  if (e.bulge === 0) {
    const [dx, dz] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
    const l = Math.hypot(dx, dz);
    return { p: [e.a[0] + t * dx, e.a[1] + t * dz], along: [dx / l, dz / l] };
  }
  const { c, r, start, sweep } = arcOf(e);
  const a = start + t * sweep;
  return {
    p: [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)],
    along: [-Math.sin(a), Math.cos(a)],
  };
}

/** The fusion face on the side of the probe, cut in zones no higher than `height`, from the top down. */
export function zonesOf(section: Section, way: 1 | -1, height: number): Zone[] {
  return section.welds
    .flat()
    .filter((e) => e.role === 'fusion' && way * (e.a[0] + e.b[0]) < 0)
    .flatMap((e) => {
      const n = Math.max(1, Math.ceil(Math.abs(e.b[1] - e.a[1]) / height - 1e-6));
      return Array.from({ length: n }, (_, i): Zone => {
        const { p, along } = on(e, (i + 0.5) / n);
        const [z1, z2] = [on(e, i / n).p[1], on(e, (i + 1) / n).p[1]];
        const flip = way * along[1] > 0 ? 1 : -1;
        return {
          at: p,
          from: Math.min(z1, z2),
          to: Math.max(z1, z2),
          out: [-flip * along[1], flip * along[0]],
        };
      });
    })
    .sort((a, b) => a.at[1] - b.at[1]);
}

/** A way from the surface to a zone: angle of the beam in the part, legs from the surface on. */
export interface ZoneWay {
  angle: number;
  legs: Leg[];
  /** From square to the face, degrees. */
  off: number;
}

/** Angle between a direction and square on to a face whose normal points to the probe, degrees. */
export const offSquare = (dir: Point, out: Point) =>
  Math.acos(Math.min(1, Math.max(-1, -(dir[0] * out[0] + dir[1] * out[1])))) / DEG;

/**
 * The beams that meet a zone `tilt` degrees from square, followed back to the surface: rays run both ways. The best
 * angle, and those within a degree of it, fewest legs first: the array may not reach the place where one of them starts. The angle in
 * the part stays between `least` and `most`, so a zone whose square beam would run along the wall gets the nearest one.
 */
export function waysTo(
  section: Section,
  zone: Zone,
  way: 1 | -1,
  up: 1 | -1,
  {
    tilt,
    least,
    most,
    legs,
    ...sound
  }: { tilt: number; least: number; most: number; legs: number; wave: Wave; cL: number; cT: number },
): ZoneWay[] {
  const found: ZoneWay[] = [];
  const square = Math.atan2(-way * zone.out[0], -zone.out[1]);
  // Square on, turned to both sides. A beam can reach the zone on its way down or on its way up.
  for (const turn of tilt ? [tilt, -tilt] : [0]) {
    const at = square + turn * DEG;
    const wanted = Math.atan2(Math.abs(Math.sin(at)), Math.abs(Math.cos(at))) / DEG;
    const angle = Math.min(most, Math.max(least, wanted));
    for (const down of [1, -1]) {
      const dir: Point = [way * Math.sin(angle * DEG), down * Math.cos(angle * DEG)];
      const back = trace(metalOf(section), { ...sound, from: zone.at, dir: [-dir[0], -dir[1]], legs });
      const last = back.findIndex((l) => l.end === (up > 0 ? 'scan' : 'back'));
      // Only the two walls throw it on: not the cap, the root bead or an end of the part.
      if (last < 0 || back.slice(0, last).some((l) => l.end !== 'scan' && l.end !== 'back')) continue;
      found.push({
        angle,
        off: offSquare(dir, zone.out),
        legs: back
          .slice(0, last + 1)
          .map((l) => ({ ...l, a: l.b, b: l.a }))
          .reverse(),
      });
    }
  }
  const beside = (a: ZoneWay) => Math.abs(a.off - tilt);
  const best = Math.min(...found.map(beside));
  return found
    .filter((a) => beside(a) < best + 1)
    .sort((a, b) => a.legs.length - b.legs.length || beside(a) - beside(b));
}
