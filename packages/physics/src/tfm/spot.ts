import type { Point, Project } from '@ultrasim/core';
import { planGroup, type Beam } from '../beams/beams.ts';
import { size as sizeOf } from '../complex.ts';
import { acrossAt, arriving, fansOf, fieldAt } from '../beams/field.ts';
import { stationsOf, type Mute } from '../signals/probe.ts';
import { lookOf } from '../signals/signals.ts';

/** The sound of one beam, on lines across its path (PHYSICS.md 5.2). One frequency: the middle of the pulse. */
export interface BeamField {
  /** Places of the lines along the path, metres from the entry, and the leg each lies on. */
  path: number[];
  leg: number[];
  /** Number of places on each line. */
  across: number;
  /** Place of each point, line after line: pairs x, z. */
  at: Float32Array;
  /** Sound pressure there, 1 at the strongest place. */
  height: Float32Array;
  /**
   * Edges of the beam on each line: where the echo of a small reflector falls to half of that in the middle of the
   * beam, so the sound there and back at -6 dB. null: the beam does not come there.
   */
  edges: ([Point, Point] | null)[];
  /** Path with the strongest sound after the first two wavelengths, metres: the real focus or the end of the near field. */
  strongest: number;
}

const LINES = 56;
const ACROSS = 49;

/** Sound of one beam of a group. A word instead: there is none, and this is why. */
export function beamField(given: Project, index: number, beamIndex: number): BeamField | Mute {
  const [project, group] = lookOf(given, index);
  const plan = planGroup(project, group);
  const made = stationsOf(project, group, plan);
  if (typeof made === 'string') return made;
  const beam = plan.beams[beamIndex] as Beam | undefined;
  // Beside the part a beam has no path.
  if (!beam?.legs.length) return 'noBeams';
  // A pair has one station with both probes; its second beam is the receiver.
  const pair = made.stations[0]?.rx && plan.beams.length === 2 && made.stations[0].beams.length === 1;
  const station = pair ? made.stations[0] : made.stations.find((s) => s.beams.includes(beamIndex));
  if (!station) return 'noBeams';
  const shot = station.shots[pair ? 0 : station.beams.indexOf(beamIndex)];
  if (!shot) return 'noBeams';
  const second = pair && beamIndex === 1;
  const emitter = second && station.rx ? station.rx : station.tx;
  const firing = second ? shot.rx : shot.tx;
  const legs = beam.legs.length;
  const fans = fansOf(
    emitter,
    Array.from({ length: legs }, () => group.wave),
  );
  const { f0 } = made.pulse;
  const f = Float64Array.of(f0);
  const wide = Math.max(...emitter.strips.map((s) => s.half));

  const whole = beam.legs.reduce((sum, l) => sum + Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), 0);
  // Wide enough for the probe itself and for a beam that opens by ten degrees on each side.
  const size = Math.max(4e-3, beam.size ?? 0);
  const field: BeamField = {
    path: [],
    leg: [],
    across: ACROSS,
    at: new Float32Array(2 * LINES * ACROSS),
    height: new Float32Array(LINES * ACROSS),
    edges: [],
    strongest: 0,
  };
  let top = 0;
  let best = 0;
  for (let i = 0; i < LINES; i++) {
    const path = ((i + 0.5) / LINES) * whole;
    let left = path;
    let n = 0;
    let l = beam.legs[0] as Beam['legs'][number];
    let long = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    while (left > long && n + 1 < legs) {
      left -= long;
      l = beam.legs[++n] as Beam['legs'][number];
      long = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    }
    const d: Point = [(l.b[0] - l.a[0]) / long, (l.b[1] - l.a[1]) / long];
    const half = 0.8 * size + path * 0.18;
    const line: number[] = [];
    for (let k = 0; k < ACROSS; k++) {
      const off = ((2 * k) / (ACROSS - 1) - 1) * half;
      const p: Point = [l.a[0] + left * d[0] - off * d[1], l.a[1] + left * d[1] + off * d[0]];
      const heard = arriving(emitter, fans, n, p);
      const v = heard.length ? fieldAt(emitter, heard, firing, f) : null;
      // The spread across the drawing: for a round element it is inside already.
      const flat = v ? Math.hypot(v.re[0] as number, v.im[0] as number) : 0;
      line.push(v && !emitter.round ? flat * sizeOf(acrossAt(emitter, wide, v.across, f0, 0)) : flat);
      field.at.set(p, 2 * (i * ACROSS + k));
    }
    field.height.set(line, i * ACROSS);
    field.path.push(path);
    field.leg.push(n);
    field.edges.push(
      edgesOf(line, (k) => {
        const off = ((2 * k) / (ACROSS - 1) - 1) * half;
        return [l.a[0] + left * d[0] - off * d[1], l.a[1] + left * d[1] + off * d[0]];
      }),
    );
    const most = Math.max(...line);
    top = Math.max(top, most);
    if (path > 2 * plan.wavelength && most > best) [best, field.strongest] = [most, path];
  }
  if (top > 0)
    for (let i = 0; i < field.height.length; i++) field.height[i] = (field.height[i] as number) / top;
  return field;
}

/** Outermost places where the sound is still 1 / sqrt 2 of the strongest on this line. */
function edgesOf(line: number[], place: (k: number) => Point): [Point, Point] | null {
  const level = Math.max(...line) * Math.SQRT1_2;
  if (!(level > 0)) return null;
  const first = line.findIndex((v) => v >= level);
  const last = line.findLastIndex((v) => v >= level);
  if (first === 0 || last === line.length - 1) return null;
  const cross = (inside: number, outside: number) => {
    const [a, b] = [line[inside] as number, line[outside] as number];
    return inside + ((a - level) / (a - b)) * (outside - inside);
  };
  return [place(cross(first, first - 1)), place(cross(last, last + 1))];
}
