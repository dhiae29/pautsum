import { focusOf, runsAcross, scansBeam, sectionOf, sizeOf, type Point } from '@ultrasim/core';
import {
  gatesOf,
  heights,
  placeOn,
  passCurve,
  pointCurve,
  readGate,
  signalAt,
  wallNumbers,
  waveAt,
  type Beam,
  type Signal,
  piecesOf,
} from '@ultrasim/physics';
import {
  drawFlaws,
  echoColor,
  layTable,
  metalPath,
  paint as picture,
  toPart,
  toScreen,
  type View,
} from '@ultrasim/render';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { axisText, BAR, drawAxes, drawBar, inside, Plot, ticks, type Axis, type Frame } from '../Plot.tsx';
import { drawEchoes, echoesAt, mergedOf, useSignals, wayTo, type Shown } from '../workers/signals.ts';
import { usePrefs, useUi } from '../ui.ts';

/** Lines over a picture. The echo colours are the same in both themes, so these are too. */
const MARK = '#ffb020';

export type Scan = ReturnType<typeof useUi.getState>['scan'];

/** What every part of the panel needs. */
export interface Look {
  shown: Shown;
  beam: number;
  place: number;
  /** Two probes that face each other: a sound path is half the way from one to the other. */
  pair: boolean;
  signal: Signal;
  height: Float32Array;
  /** Axes count in the unit of the screen, so that their steps are round there. */
  per: number;
  unit: string;
  zoom: [from: number, to: number] | null;
}

/** The part of the sound path that is shown. A pair hears nothing before the lateral wave. */
const spanOf = ({ shown, pair, zoom }: Pick<Look, 'shown' | 'pair' | 'zoom'>): [from: number, to: number] => {
  const { samples, dt, c } = shown.screen.signals;
  const [from, to] = [pair ? Math.max(0, shown.group.pcs / 2 - 5e-3) : 0, (samples * dt * c) / 2];
  // A zoom from another group may lie beside what this one hears.
  if (!zoom || zoom[0] >= to || zoom[1] <= from) return [from, to];
  return [Math.max(from, zoom[0]), Math.min(to, zoom[1])];
};

/** Depth and place of an echo after this sound path. Pairs: for something in the middle between the probes. */
export function whereIs({ shown, beam, pair }: Look, path: number): { x: number | null; z: number } | null {
  const b = shown.plan.beams[beam] as Beam;
  if (shown.group.kind === 'tandem' || shown.group.kind === 'through') return null;
  if (!pair) return placeOn(b, path);
  const half = shown.group.pcs / 2;
  const first = b.legs[0];
  if (path < half || !first) return null;
  const down = Math.sign(first.b[1] - first.a[1]) || 1;
  return { x: null, z: first.a[1] + down * Math.sqrt(path * path - half * half) };
}

/** The echo that the pictures point at: mark 1, or else the highest one in gate A when it is over the gate. */
export function echoOf({ shown, beam, height }: Look, marks: readonly number[] | null): number | null {
  if (marks?.[0] !== undefined) return marks[0];
  const { dt, c } = shown.screen.signals;
  const gate = gatesOf(shown.group, shown.plan.beams[beam], height, dt, c).find((g) => g.name === 'A');
  const r = gate && readGate(gate, height, dt, c);
  return r?.over ? r.path : null;
}

/** The axis along the sound, counting what the user chose. room: how many numbers fit on it. */
function useAlong(look: Look): (room: number) => Axis {
  const { t } = useTranslation();
  const { axis, unit: units } = usePrefs();
  const { shown, per, unit } = look;
  const [from, to] = spanOf(look);
  return (room) => {
    if (axis === 'time' || (axis === 'depth' && ['tandem', 'through'].includes(shown.group.kind))) {
      const each = 2 / shown.screen.signals.c / sizeOf('time', units);
      return { from: from * each, to: to * each, title: `${t('signals.time')}, ${units.time}` };
    }
    if (axis === 'path') return { from: from * per, to: to * per, title: `${t('signals.path')}, ${unit}` };
    // Depth turns round at every wall, so its numbers stand where the beam passes that depth.
    const n = 600;
    const spots = Array.from({ length: n + 1 }, (_, i) => {
      const path = from + ((to - from) * i) / n;
      return { path, depth: whereIs(look, path) };
    });
    const all = spots.flatMap((s) => (s.depth ? [s.depth.z * per] : []));
    const at: [number, string][] = [];
    let last = -Infinity;
    const far = (to - from) / (1.5 * room);
    const legs = Math.max(1, new Set(spots.map((s) => (s.depth as { leg?: number } | null)?.leg)).size);
    const round = all.length ? ticks(Math.min(...all), Math.max(...all), Math.max(2, room / legs)) : [];
    for (let i = 0; i < n; i++) {
      const [a, b] = [spots[i], spots[i + 1]] as [(typeof spots)[number], (typeof spots)[number]];
      if (!a.depth || !b.depth) continue;
      const [low, high] = [a.depth.z * per, b.depth.z * per];
      for (const v of round) {
        if ((v - low) * (v - high) > 0 || low === high) continue;
        const path = a.path + ((v - low) / (high - low)) * (b.path - a.path);
        if (path - last < far) continue;
        at.push([path * per, axisText(v)]);
        last = path;
      }
    }
    return { from: from * per, to: to * per, title: `${t('signals.depth')}, ${unit}`, at };
  };
}

export function AScan(look: Look) {
  const { t } = useTranslation();
  const marks = useUi((s) => s.marks);
  const { shown, beam, signal, height } = look;
  const [from, end] = spanOf(look);
  const along = useAlong(look);
  const limit = (path: number) => Math.max(0, Math.min(end, path));
  const paint = useCallback(
    (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => {
      const { screen, group, project } = shown;
      const { dt, c, samples, f0, hole } = screen.signals;
      const { rectify } = group;
      const wave = group.kind === 'tofd' || rectify === 'rf';
      const low = wave ? -100 : 0;
      const f = inside(w, h, 10);
      const X = (path: number) => f.x + ((path - from) / (end - from)) * f.w;
      const Y = (p: number) => f.y + ((100 - Math.max(low, Math.min(100, p))) / (100 - low)) * f.h;
      const upright = (path: number) => {
        g.beginPath();
        g.moveTo(X(path), f.y);
        g.lineTo(X(path), f.y + f.h);
        g.stroke();
      };
      drawAxes(g, f, color, along(f.w / 48), { from: 100, to: low, title: '%' }, true);
      g.save();
      g.beginPath();
      g.rect(f.x, f.y, f.w, f.h);
      g.clip();
      g.strokeStyle = color('trace');
      g.lineWidth = 1.5;
      g.lineJoin = 'round';
      g.beginPath();
      // Every sample counts: where several fall on one pixel, the highest is drawn.
      const n = Math.round(f.w * 2);
      const each = (2 * (end - from)) / c / n;
      for (let i = 0; i < n; i++) {
        const time = (2 * from) / c + i * each;
        let y = 0;
        if (wave || rectify !== 'full') {
          // Several looks at each wave, so that no top falls between two pixels.
          const looks = Math.ceil(each * f0 * 12);
          let [least, most] = [Infinity, -Infinity];
          for (let k = 0; k < looks; k++) {
            const v = waveAt(signal, f0, dt, time + (k * each) / looks);
            [least, most] = [Math.min(least, v), Math.max(most, v)];
          }
          if (wave && i && looks > 1) g.lineTo(f.x + i / 2, Y(least));
          y = wave ? most : Math.max(0, rectify === 'positive' ? most : -least);
        } else
          for (let k = Math.floor(time / dt); k <= Math.floor((time + each) / dt); k++)
            y = Math.max(y, height[k] ?? 0);
        if (i) g.lineTo(f.x + i / 2, Y(y));
        else g.moveTo(f.x, Y(y));
      }
      g.stroke();
      if (project.signal.correction !== 'none' && group.kind !== 'tofd') {
        // The echo of the reference hole along the path: the DAC curve. With TCG it is a straight line.
        g.strokeStyle = color('mute');
        g.setLineDash([6, 4]);
        g.beginPath();
        let open = false;
        for (let k = 0; k < samples; k += 4) {
          const i = beam * samples + k;
          const y = (hole[i] as number) * (screen.gain[i] as number);
          if (y < 1) continue;
          if (open) g.lineTo(X((k * dt * c) / 2), Y(y));
          else g.moveTo(X((k * dt * c) / 2), Y(y));
          open = true;
        }
        g.stroke();
        g.setLineDash([]);
      }
      g.textBaseline = 'bottom';
      g.textAlign = 'left';
      for (const gate of gatesOf(group, shown.plan.beams[beam], height, dt, c)) {
        const y = Y(gate.level);
        g.strokeStyle = g.fillStyle = color('accent');
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(X(gate.from), y);
        g.lineTo(X(gate.to), y);
        g.stroke();
        g.fillText(gate.name, Math.max(f.x, X(gate.from)) + 3, y - 3);
      }
      marks?.forEach((m, i) => {
        if (i && marks[0] === m) return;
        g.strokeStyle = g.fillStyle = color('ink');
        g.lineWidth = 1;
        upright(m);
        g.fillText(String(i + 1), X(m) + 3, f.y + 14);
      });
      g.restore();
    },
    [shown, beam, signal, height, along, marks, from, end],
  );
  return (
    <Plot
      label={t('signals.ascanLabel', { n: beam + 1 })}
      paint={paint}
      onPoint={(x, _, w, h, e, first) => {
        const f = inside(w, h, 10);
        const at = limit(from + ((x - f.x) / f.w) * (end - from));
        useUi.setState(({ marks: old }) => ({
          marks: first && !e.shiftKey ? [at, at] : [old?.[0] ?? at, at],
        }));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') useUi.setState({ marks: null });
        const by = { ArrowLeft: -2e-4, ArrowRight: 2e-4 }[e.key];
        if (!by || e.ctrlKey || e.altKey || e.metaKey) return;
        e.preventDefault();
        const [a, b] = marks ?? [(from + end) / 2, (from + end) / 2];
        // Until mark 2 is set apart it goes along with mark 1.
        if (e.shiftKey) useUi.setState({ marks: [a, limit(b + by)] });
        else useUi.setState({ marks: [limit(a + by), a === b ? limit(a + by) : b] });
      }}
    />
  );
}

/** Where the cross-section stands in its plot: the weld and what is beside it, or everything the beams reach. */
function sectionView({ project, plan }: Shown, f: Frame, near: readonly Point[] = []): View {
  const section = sectionOf(project);
  const ends = plan.beams.flatMap((b) => b.legs.flatMap((l) => [l.a, l.b]));
  const [xs, zs] = [ends.map((p) => p[0]), ends.map((p) => p[1])];
  const box = near.length ? near : null;
  const { x1, x2, z1, z2 } = box
    ? {
        x1: Math.min(...box.map((p) => p[0])) - 4e-3,
        x2: Math.max(...box.map((p) => p[0])) + 4e-3,
        z1: Math.min(...box.map((p) => p[1])) - 2e-3,
        z2: Math.max(...box.map((p) => p[1])) + 2e-3,
      }
    : project.weld
      ? focusOf(section)
      : { x1: Math.min(...xs), x2: Math.max(...xs), z1: Math.min(...zs), z2: Math.max(...zs) };
  const scale = Math.min(f.w / (x2 - x1 || 1e-3), f.h / (z2 - z1 || 1e-3)) * 0.94;
  return {
    scale,
    x: f.x + f.w / 2 - ((x1 + x2) / 2) * scale,
    y: f.y + f.h / 2 - ((z1 + z2) / 2) * scale,
  };
}

/** The beam that passes nearest to a point of the cross-section. */
function nearestBeam({ plan }: Shown, [x, z]: readonly [number, number]): number {
  const away = plan.beams.map((beam) =>
    Math.min(
      ...beam.legs.map(({ a, b }) => {
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(x - a[0] - k * dx, z - a[1] - k * dz);
      }),
    ),
  );
  return away.indexOf(Math.min(...away));
}

/** Pictures that lie in the cross-section. */
const inSection = (scan: Scan) => scan === 'sector' || scan === 'end' || scan === 'merged';

/** Colours of the wall map: the thinnest place, or the limit when that is thinner, is 100 %. */
export function wallScale(shown: Shown) {
  const { wall } = shown.scans;
  if (!wall) return null;
  const limit = shown.project.signal.wallLimit;
  const numbers = wallNumbers(wall, shown.screen.signals.beams, limit);
  const thin = Math.min(numbers.least?.wall ?? 0, limit || Infinity);
  // An even wall is no wall loss: without this its last hundredth of a millimetre would fill the scale.
  const room = Math.max(numbers.most - thin, 1e-3);
  return { ...numbers, limit, thin: numbers.most - room, room, wall };
}

/** Every scan but the cross-section: a table of heights, one column for each place along the weld. */
function tableOf(
  { shown, pair, zoom }: Pick<Look, 'shown' | 'pair' | 'zoom'>,
  beam: number,
  scan: Scan,
  wave: boolean,
): HTMLCanvasElement | null {
  const { scans, places, screen } = shown;
  const { beams, dt, c, f0 } = screen.signals;
  if (inSection(scan) || scan === 'list' || scan === 'strip') return null;
  const lay = (rows: number, value: (place: number, row: number) => number) =>
    picture(layTable(places, rows, places, rows, value), wave ? 'wave' : 'echo');
  if (scan === 'top') return lay(beams, (p, b) => scans.top[p * beams + b] as number);
  if (scan === 'wall') {
    const scale = wallScale(shown);
    if (!scale) return null;
    const value = new Float32Array(places * beams);
    // Across: places. Down: beams. No echo stays empty.
    for (let p = 0; p < places; p++)
      for (let b = 0; b < beams; b++)
        value[b * places + p] = 100 * (1 - ((scale.wall[p * beams + b] as number) - scale.thin) / scale.room);
    return picture({ width: places, height: beams, value }, 'echo');
  }
  if (scan === 'side') {
    const { rows } = scans.depths;
    return lay(rows, (p, r) => scans.side[p * rows + r] as number);
  }
  const [from, end] = spanOf({ shown, pair, zoom });
  // Eight rows in each period show the wave whole. Its height needs fewer.
  const rows = Math.min(3000, Math.ceil(((2 * (end - from)) / c) * f0 * (wave ? 8 : 3)));
  const each = (2 * (end - from)) / c / rows;
  const columns = Array.from({ length: places }, (_, p) => {
    const s = signalAt(screen, beam, p);
    if (wave) return (time: number) => waveAt(s, f0, dt, time);
    const h = heights(s);
    return (time: number) => h[Math.round(time / dt)] ?? 0;
  });
  return lay(rows, (p, r) => (columns[p] as (time: number) => number)((2 * from) / c + (r + 0.5) * each));
}

export function ScanPlot(props: Look & { scan: Scan }) {
  const { t } = useTranslation();
  const { shown, beam, place, per, unit, pair, scan, zoom, height } = props;
  const palette = usePrefs((s) => s.palette);
  const marks = useUi((s) => s.marks);
  const signals = useSignals();
  const echo = echoOf(props, marks);
  const along = useAlong(props);
  const wave = shown.group.kind === 'tofd' && scan === 'along';
  // The B-scan is of one beam. The others show all beams and stay the same when another one is chosen.
  const ofBeam = scan === 'along' ? beam : 0;
  const table = useMemo(() => {
    // The colours are those of the moment.
    void palette;
    return tableOf({ shown, pair, zoom }, ofBeam, scan, wave);
  }, [shown, pair, zoom, ofBeam, scan, wave, palette]);
  const merged = useMemo(
    () => (scan === 'merged' ? mergedOf(signals, shown.project) : []),
    [scan, signals, shown],
  );
  /** The beam along the part of the path that is zoomed in on. */
  const near = useMemo(() => {
    if (!zoom || pair) return [];
    return Array.from({ length: 41 }, (_, i) =>
      placeOn(shown.plan.beams[beam] as Beam, zoom[0] + ((zoom[1] - zoom[0]) * i) / 40),
    ).flatMap((p): Point[] => (p ? [[p.x, p.z]] : []));
  }, [zoom, pair, shown, beam]);
  const { plan, places, scans, project, screen } = shown;
  const { beams } = screen.signals;
  const [from, end] = spanOf(props);
  const paint = useCallback(
    (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => {
      const f = inside(w, h, BAR);
      const size = (v: number) => v * per;
      const scale = scan === 'wall' ? wallScale(shown) : null;
      const inUnit = (v: number) => axisText(Number(size(v).toPrecision(3)));
      drawBar(
        g,
        f,
        w,
        color,
        wave,
        scale
          ? [0, 0.5, 1].map((share) => [share, inUnit(scale.thin + (1 - share) * scale.room)])
          : undefined,
      );
      if (scan === 'strip') {
        const tall = f.h / (beams + 1);
        const wide = f.w / places;
        const { gateALevel, zoneGate } = shown.group;
        drawAxes(
          g,
          f,
          color,
          {
            from: -size((places * project.signal.step) / 2),
            to: size((places * project.signal.step) / 2),
            title: `${t('axis.scan')}, ${unit}`,
          },
          {
            from: 0,
            to: beams + 1,
            title: `${t('signals.stripAxis')}, ${unit}`,
            at: Array.from({ length: beams + 1 }, (_, b): [number, string] => {
              const zone = plan.beams[b]?.zone;
              return [b + 0.5, zone ? inUnit(zone.at[1]) : ''];
            }),
          },
          false,
        );
        for (let b = 0; b <= beams; b++) {
          const low = f.y + (b + 1) * tall;
          const full = tall - 3;
          for (let p = 0; p < places; p++) {
            const high = b === beams ? 100 * (screen.contact[p] ?? 1) : (scans.top[p * beams + b] as number);
            // Over the gate, or full contact: strong. The rest stays behind.
            g.fillStyle = echoColor(b === beams ? (high < 100 ? 80 : 25) : high);
            const h = Math.max(1, (Math.min(100, high) / 100) * full);
            g.fillRect(f.x + p * wide, low - h, wide + 0.5, h);
            const shift = b < beams ? (scans.shift?.[p * beams + b] ?? NaN) : NaN;
            if (Number.isNaN(shift)) continue;
            // Place of the echo against the face: the middle of the strip is the face itself.
            g.fillStyle = color('ink');
            g.fillRect(f.x + p * wide, low - tall / 2 + (shift / zoneGate) * (tall / 2) - 1, wide + 0.5, 2);
          }
          g.strokeStyle = color('line');
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(f.x, low);
          g.lineTo(f.x + f.w, low);
          g.stroke();
          if (b === beams) {
            // Longer than a number, so it stands in the strip itself.
            g.fillStyle = '#ffffff';
            g.textAlign = 'left';
            g.textBaseline = 'middle';
            g.fillText(t('signals.contact'), f.x + 6, low - tall / 2);
            continue;
          }
          g.setLineDash([4, 4]);
          g.strokeStyle = color('mute');
          g.beginPath();
          g.moveTo(f.x, low - (gateALevel / 100) * full);
          g.lineTo(f.x + f.w, low - (gateALevel / 100) * full);
          g.stroke();
          g.setLineDash([]);
        }
        g.strokeStyle = MARK;
        g.lineWidth = 1.5;
        const x = f.x + ((place + 0.5) / places) * f.w;
        g.beginPath();
        g.moveTo(x, f.y);
        g.lineTo(x, f.y + f.h);
        g.rect(f.x, f.y + beam * tall, f.w, tall);
        g.stroke();
        return;
      }
      if (inSection(scan)) {
        const view = sectionView(shown, f, near);
        const metal = metalPath(project, view);
        g.save();
        g.beginPath();
        g.rect(f.x, f.y, f.w, f.h);
        g.clip();
        g.save();
        g.clip(metal, 'evenodd');
        g.fillStyle = echoColor(0);
        g.fillRect(f.x, f.y, f.w, f.h);
        const of = scan === 'merged' && merged.length ? merged : [shown];
        drawEchoes(g, echoesAt(of, scan === 'sector' ? place : null), view);
        g.restore();
        g.strokeStyle = '#a3afbc';
        g.lineWidth = 1;
        g.stroke(metal);
        g.strokeStyle = MARK;
        g.lineWidth = 1.5;
        g.beginPath();
        for (const { a, b } of (plan.beams[beam] as Beam).legs.flatMap(piecesOf)) {
          g.moveTo(...toScreen(view, a));
          g.lineTo(...toScreen(view, b));
        }
        g.stroke();
        const way = echo === null || pair ? [] : wayTo(plan.beams[beam] as Beam, echo);
        const last = way.at(-1);
        if (last) {
          // The way of the sound to the echo, and the place it comes from.
          g.lineWidth = 3.5;
          g.beginPath();
          way.forEach((p, i) => (i ? g.lineTo(...toScreen(view, p)) : g.moveTo(...toScreen(view, p))));
          g.stroke();
          const [x, y] = toScreen(view, last);
          g.lineWidth = 2;
          g.beginPath();
          g.arc(x, y, 7, 0, 7);
          g.moveTo(x - 11, y);
          g.lineTo(x + 11, y);
          g.moveTo(x, y - 11);
          g.lineTo(x, y + 11);
          g.stroke();
        }
        drawFlaws(g, project, view, color, -1, true);
        g.restore();
        const [x1, z1] = toPart(view, f.x, f.y);
        const [x2, z2] = toPart(view, f.x + f.w, f.y + f.h);
        drawAxes(
          g,
          f,
          color,
          {
            from: size(x1),
            to: size(x2),
            title: `${t(shown.group.look === 'along' ? 'axis.scan' : 'axis.index')}, ${unit}`,
          },
          { from: size(z1), to: size(z2), title: `${t('axis.depth')}, ${unit}` },
          false,
        );
        return;
      }
      const { depths } = scans;
      // The part of the depth that the zoomed beam passes.
      const deep = near.length ? near.map((p) => p[1]) : [depths.from, depths.to];
      const [high, low] = [Math.max(depths.from, Math.min(...deep)), Math.min(depths.to, Math.max(...deep))];
      if (table) {
        g.imageSmoothingEnabled = wave;
        const row = (z: number) => ((z - depths.from) / (depths.to - depths.from)) * table.height;
        if (scan === 'side')
          g.drawImage(table, 0, row(high), table.width, row(low) - row(high), f.x, f.y, f.w, f.h);
        else g.drawImage(table, f.x, f.y, f.w, f.h);
      }
      const half = size((places * project.signal.step) / 2);
      const across = (b: number) => (plan.beams[b] as Beam).entry[0];
      const angle = (b: number) => {
        const at = plan.beams[Math.floor(b)];
        return at && Number.isInteger(b) ? `${Math.round(at.angle)}°` : '';
      };
      drawAxes(
        g,
        f,
        color,
        {
          from: -half,
          to: half,
          title: `${t(runsAcross(shown.group) ? 'axis.index' : 'axis.scan')}, ${unit}`,
        },
        scan === 'wall'
          ? { from: size(across(0)), to: size(across(beams - 1)), title: `${t('axis.index')}, ${unit}` }
          : scan === 'top'
            ? { from: 0, to: beams, title: t('signals.angle'), show: angle }
            : scan === 'side'
              ? { from: size(high), to: size(low), title: `${t('axis.depth')}, ${unit}` }
              : along(f.h / 34),
        false,
      );
      g.strokeStyle = MARK;
      g.lineWidth = 1.5;
      g.beginPath();
      const x = f.x + ((place + 0.5) / places) * f.w;
      g.moveTo(x, f.y);
      g.lineTo(x, f.y + f.h);
      if (scan === 'top' || scan === 'wall') {
        const y = f.y + ((beam + 0.5) / beams) * f.h;
        g.moveTo(f.x, y);
        g.lineTo(f.x + f.w, y);
      }
      const tip = wave && marks ? whereIs({ ...props, height }, marks[0]) : null;
      if (tip) {
        // A single point under the weld draws this line. An echo that is flatter along its middle is longer.
        const deepest = tip.z - ((plan.beams[0] as Beam).entry[1] ?? 0);
        for (let i = 0; i <= 120; i++) {
          const share = i / 120;
          const y = (share * places - place - 0.5) * project.signal.step;
          const path = (scansBeam(shown.group) ? passCurve : pointCurve)(shown.group.pcs / 2, deepest, y);
          const at = [f.x + share * f.w, f.y + ((path - from) / (end - from)) * f.h] as const;
          if (at[1] > f.y + f.h || !i) g.moveTo(at[0], Math.min(at[1], f.y + f.h));
          else g.lineTo(...at);
        }
        g.stroke();
      }
    },
    [
      props,
      shown,
      plan,
      places,
      scans,
      project,
      beams,
      beam,
      place,
      per,
      unit,
      scan,
      wave,
      table,
      from,
      end,
      t,
      near,
      merged,
      screen,
      echo,
      along,
      marks,
      height,
      pair,
    ],
  );
  return (
    <Plot
      label={t(`signals.caption.${wave ? 'tofd' : scan}`)}
      paint={paint}
      onPoint={(x, y, w, h) => {
        const f = inside(w, h, BAR);
        const step = (share: number, count: number) =>
          Math.max(0, Math.min(count - 1, Math.floor(share * count)));
        if (inSection(scan))
          useUi.setState({ beam: nearestBeam(shown, toPart(sectionView(shown, f, near), x, y)) });
        else useUi.setState({ place: step((x - f.x) / f.w, places) });
        if (scan === 'strip') useUi.setState({ beam: Math.min(beams - 1, step((y - f.y) / f.h, beams + 1)) });
        if (scan === 'top' || scan === 'wall') useUi.setState({ beam: step((y - f.y) / f.h, beams) });
      }}
    />
  );
}
