import { focusOf, sectionOf } from '@ultrasim/core';
import { gatesOf, heights, placeOn, signalAt, waveAt, type Beam, type Signal } from '@ultrasim/physics';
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
import { BAR, drawAxes, drawBar, inside, Plot, type Frame } from './Plot.tsx';
import { drawEchoes, echoesAt, type Shown } from './signals.ts';
import { useUi } from './ui.ts';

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
}

/** The part of the sound path that is shown. A pair hears nothing before the lateral wave. */
const spanOf = (shown: Shown, pair: boolean): [from: number, to: number] => {
  const { samples, dt, c } = shown.screen.signals;
  return [pair ? Math.max(0, shown.group.pcs / 2 - 5e-3) : 0, (samples * dt * c) / 2];
};

/** Depth and place of an echo after this sound path. Pairs: for something in the middle between the probes. */
export function whereIs({ shown, beam, pair }: Look, path: number): { x: number | null; z: number } | null {
  const b = shown.plan.beams[beam] as Beam;
  if (shown.group.kind === 'tandem') return null;
  if (!pair) return placeOn(b, path);
  const half = shown.group.pcs / 2;
  const first = b.legs[0];
  if (path < half || !first) return null;
  const down = Math.sign(first.b[1] - first.a[1]) || 1;
  return { x: null, z: first.a[1] + down * Math.sqrt(path * path - half * half) };
}

export function AScan(look: Look) {
  const { t } = useTranslation();
  const marks = useUi((s) => s.marks);
  const { shown, beam, pair, signal, height, per, unit } = look;
  const [from, end] = spanOf(shown, pair);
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
      drawAxes(
        g,
        f,
        color,
        { from: from * per, to: end * per, title: `${t('signals.path')}, ${unit}` },
        { from: 100, to: low, title: '%' },
        true,
      );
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
      for (const gate of gatesOf(group, height, dt, c)) {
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
    [shown, beam, signal, height, per, unit, marks, from, end, t],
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
function sectionView({ project, plan }: Shown, f: Frame): View {
  const section = sectionOf(project);
  const ends = plan.beams.flatMap((b) => b.legs.flatMap((l) => [l.a, l.b]));
  const [xs, zs] = [ends.map((p) => p[0]), ends.map((p) => p[1])];
  const { x1, x2, z1, z2 } = project.weld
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

/** Every scan but the cross-section: a table of heights, one column for each place along the weld. */
function tableOf(
  shown: Shown,
  pair: boolean,
  beam: number,
  scan: Scan,
  wave: boolean,
): HTMLCanvasElement | null {
  const { scans, places, screen } = shown;
  const { beams, dt, c, f0 } = screen.signals;
  if (scan === 'sector') return null;
  const lay = (rows: number, value: (place: number, row: number) => number) =>
    picture(layTable(places, rows, places, rows, value), wave ? 'wave' : 'echo');
  if (scan === 'top') return lay(beams, (p, b) => scans.top[p * beams + b] as number);
  if (scan === 'side') {
    const { rows } = scans.depths;
    return lay(rows, (p, r) => scans.side[p * rows + r] as number);
  }
  const [from, end] = spanOf(shown, pair);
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
  const { shown, beam, place, per, unit, pair, scan } = props;
  const wave = shown.group.kind === 'tofd' && scan === 'along';
  // The B-scan is of one beam. The others show all beams and stay the same when another one is chosen.
  const ofBeam = scan === 'along' ? beam : 0;
  const table = useMemo(() => tableOf(shown, pair, ofBeam, scan, wave), [shown, pair, ofBeam, scan, wave]);
  const { plan, places, scans, project, screen } = shown;
  const { beams } = screen.signals;
  const [from, end] = spanOf(shown, pair);
  const paint = useCallback(
    (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => {
      const f = inside(w, h, BAR);
      const size = (v: number) => v * per;
      drawBar(g, f, w, color, wave);
      if (scan === 'sector') {
        const view = sectionView(shown, f);
        const metal = metalPath(project, view);
        g.save();
        g.beginPath();
        g.rect(f.x, f.y, f.w, f.h);
        g.clip();
        g.save();
        g.clip(metal, 'evenodd');
        g.fillStyle = echoColor(0);
        g.fillRect(f.x, f.y, f.w, f.h);
        drawEchoes(g, echoesAt(shown, place), view);
        g.restore();
        g.strokeStyle = '#a3afbc';
        g.lineWidth = 1;
        g.stroke(metal);
        g.strokeStyle = MARK;
        g.lineWidth = 1.5;
        g.beginPath();
        for (const { a, b } of (plan.beams[beam] as Beam).legs) {
          g.moveTo(...toScreen(view, a));
          g.lineTo(...toScreen(view, b));
        }
        g.stroke();
        drawFlaws(g, project, view, color, -1, true);
        g.restore();
        const [x1, z1] = toPart(view, f.x, f.y);
        const [x2, z2] = toPart(view, f.x + f.w, f.y + f.h);
        drawAxes(
          g,
          f,
          color,
          { from: size(x1), to: size(x2), title: `${t('axis.index')}, ${unit}` },
          { from: size(z1), to: size(z2), title: `${t('axis.depth')}, ${unit}` },
          false,
        );
        return;
      }
      if (table) {
        g.imageSmoothingEnabled = wave;
        g.drawImage(table, f.x, f.y, f.w, f.h);
      }
      const { depths } = scans;
      const half = size((places * project.signal.step) / 2);
      const angle = (b: number) => {
        const at = plan.beams[Math.floor(b)];
        return at && Number.isInteger(b) ? `${Math.round(at.angle)}°` : '';
      };
      drawAxes(
        g,
        f,
        color,
        { from: -half, to: half, title: `${t('axis.scan')}, ${unit}` },
        scan === 'top'
          ? { from: 0, to: beams, title: t('signals.angle'), show: angle }
          : scan === 'side'
            ? { from: size(depths.from), to: size(depths.to), title: `${t('axis.depth')}, ${unit}` }
            : { from: size(from), to: size(end), title: `${t('signals.path')}, ${unit}` },
        false,
      );
      g.strokeStyle = MARK;
      g.lineWidth = 1.5;
      g.beginPath();
      const x = f.x + ((place + 0.5) / places) * f.w;
      g.moveTo(x, f.y);
      g.lineTo(x, f.y + f.h);
      if (scan === 'top') {
        const y = f.y + ((beam + 0.5) / beams) * f.h;
        g.moveTo(f.x, y);
        g.lineTo(f.x + f.w, y);
      }
      g.stroke();
    },
    [shown, plan, places, scans, project, beams, beam, place, per, unit, scan, wave, table, from, end, t],
  );
  return (
    <Plot
      label={t(`signals.caption.${wave ? 'tofd' : scan}`)}
      paint={paint}
      onPoint={(x, y, w, h) => {
        const f = inside(w, h, BAR);
        const step = (share: number, count: number) =>
          Math.max(0, Math.min(count - 1, Math.floor(share * count)));
        if (scan === 'sector')
          useUi.setState({ beam: nearestBeam(shown, toPart(sectionView(shown, f), x, y)) });
        else useUi.setState({ place: step((x - f.x) / f.w, places) });
        if (scan === 'top') useUi.setState({ beam: step((y - f.y) / f.h, beams) });
      }}
    />
  );
}
