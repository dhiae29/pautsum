import { isPair, needsFlat, runsAcross, scansBeam, sizeOf } from '@ultrasim/core';
import { equalDisc, gatesOf, halfDrop, heights, readGate, signalAt, type Beam } from '@ultrasim/physics';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { Explain } from '../Explain.tsx';
import { DropChoice, Indications } from './Indications.tsx';
import { Trust } from '../Trust.tsx';
import { TfmPanel } from './TfmPanel.tsx';
import { button } from '../form.tsx';
import { AScan, ScanPlot, wallScale, whereIs, type Look, type Scan } from './scanPlots.tsx';
import {
  alongOf,
  isMerged,
  placeNow,
  shownOf,
  useSignals,
  wantSignals,
  type Shown,
} from '../workers/signals.ts';
import { activeIndex, useProject } from '../store.ts';
import { AXES, usePrefs, useUi, type PathAxis } from '../ui.ts';
import { factText, percent } from '../words.ts';

/** The gates and the marks of the A-scan in numbers. */
function Readings(look: Look) {
  const { t, i18n } = useTranslation();
  const marks = useUi((s) => s.marks);
  const wanted = useUi((s) => s.drop);
  const unit = usePrefs((s) => s.unit);
  const { shown, beam, pair, height } = look;
  const { screen, group, project, scans, places } = shown;
  const { dt, c, samples, beams, hole, disc } = screen.signals;
  const sampleAt = (path: number) => Math.min(samples - 1, Math.max(0, Math.round((2 * path) / c / dt)));
  const column = (name: string, top: number, path: number, over = false) => {
    const i = beam * samples + sampleAt(path);
    const h = (hole[i] as number) * (screen.gain[i] as number);
    const against = h > 0 && top > 0 ? 20 * Math.log10(top / h) : null;
    const equal = disc && against !== null ? equalDisc(against, project.signal.disc) : null;
    return { name, over, values: { top, against, equal, path, ...whereIs(look, path) } };
  };
  const gates = gatesOf(group, shown.plan.beams[beam], height, dt, c).flatMap((gate) => {
    const r = readGate(gate, height, dt, c);
    return r ? [column(t('signals.gate', { name: gate.name }), r.height, r.path, r.over)] : [];
  });
  const set = marks?.filter((m, i) => i === 0 || m !== marks[0]) ?? [];
  const marked = set.map((path, i) =>
    column(t('signals.mark', { n: i + 1 }), height[sampleAt(path)] as number, path),
  );
  const columns = [...gates, ...marked];
  const [one, two] = marked;
  const line = useMemo(
    () => Array.from({ length: places }, (_, p) => scans.top[p * beams + beam] as number),
    [scans, places, beams, beam],
  );
  const drop = halfDrop(line, project.signal.step, group.gateALevel, wanted);
  const text = (v: number, as: Parameters<typeof factText>[1]) => factText(v, as, unit, i18n.language);
  const rows = [
    ['height', 'top', null],
    [disc ? 'againstDisc' : 'against', 'against', 'level'],
    ...(disc ? [['equal', 'equal', 'length'] as const] : []),
    ['path', 'path', 'length'],
    ['depth', 'z', 'length'],
    ...(pair ? [] : [['across', 'x', 'length'] as const]),
  ] as const;
  const cell = 'ps-3 py-0.5 text-end whitespace-nowrap';
  return (
    <div className="p-2 text-xs @3xl:w-min @3xl:min-w-60">
      <table className="w-full">
        <caption className="sr-only">{t('signals.readings')}</caption>
        <thead>
          <tr className="text-mute">
            <td />
            {[...columns.map((k) => k.name), ...(two ? [t('signals.difference')] : [])].map((name) => (
              <th key={name} scope="col" className={`${cell} font-normal`}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, key, as]) => {
            const [a, b] = [one?.values[key], two?.values[key]];
            return (
              <tr key={name} className="border-t border-line">
                <th scope="row" className="py-0.5 text-start font-normal text-mute">
                  <span className="flex items-center gap-1">
                    {t(`signals.${name}`)}
                    {name === 'against' && <Explain id="hole" />}
                    {name === 'equal' && <Explain id="dgs" />}
                    {name === 'depth' && pair && <Explain id="tipHeight" />}
                  </span>
                </th>
                {columns.map((k) => {
                  const v = k.values[key];
                  return (
                    <td key={k.name} dir="ltr" className={`num ${cell}`}>
                      {v == null ? '–' : as ? text(v, as) : `${Math.round(v)} %`}
                      {name === 'height' && k.over && (
                        <span role="img" aria-label={t('signals.over')} className="text-accent">
                          {' ▲'}
                        </span>
                      )}
                    </td>
                  );
                })}
                {two && (
                  <td dir="ltr" className={`num ${cell}`}>
                    {as && a != null && b != null ? text(b - a, as) : ''}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!pair &&
        !needsFlat(group) &&
        group.kind !== 'through' &&
        (group.kind === 'zonal' || group.gateATo > group.gateAFrom) && (
          <p className="mt-2 flex items-center gap-2 border-t border-line pt-1">
            <DropChoice />
            <span className="text-mute">
              {t(drop ? 'signals.length' : 'signals.lengthNone', { drop: wanted })}
            </span>
            {drop && (
              <span dir="ltr" className="num" data-testid="half-drop">
                {text(drop.length, 'length')}
              </span>
            )}
            <Explain id="halfDrop" />
          </p>
        )}
      <p className="mt-2 text-mute">{t('signals.marksHint')}</p>
      {marks && (
        <button className={`${button} mt-1`} onClick={() => useUi.setState({ marks: null })}>
          {t('signals.clear')}
        </button>
      )}
    </div>
  );
}

/** Which pictures make sense for this technique. */
function scansFor({ group, screen, project, scans }: Shown): Scan[] {
  // Through-transmission: a flaw is a loss there, so there is no list of echoes.
  if (group.kind === 'through') return ['along'];
  if (needsFlat(group))
    return screen.signals.beams > 1 && !scansBeam(group) ? ['sector', 'along', 'top'] : ['along'];
  if (isPair(group.kind)) return ['along', 'list'];
  if (group.kind === 'tandem') return ['along', 'top'];
  const merged: Scan[] = project.groups.filter(isMerged).length > 1 ? ['merged'] : [];
  return screen.signals.beams > 1
    ? [
        ...(scans.shift ? (['strip'] as const) : []),
        ...(scans.wall ? (['wall'] as const) : []),
        'sector',
        'along',
        'top',
        'side',
        'end',
        ...merged,
        'list',
      ]
    : ['along', 'side', ...merged, 'list'];
}

function Panel({ shown, stale }: { shown: Shown; stale: boolean }) {
  const { t, i18n } = useTranslation();
  const { beam: wantedBeam, place: wantedPlace, scan: wantedScan, zoom, marks } = useUi();
  const axis = usePrefs((s) => s.axis);
  const unit = usePrefs((s) => s.unit);
  const { group, plan, screen, places, project } = shown;
  const { beams, filled, lateral } = screen.signals;
  const beam = Math.min(wantedBeam, beams - 1);
  const place = placeNow(shown, wantedPlace);
  const signal = useMemo(() => signalAt(screen, beam, place), [screen, beam, place]);
  const height = useMemo(() => heights(signal), [signal]);
  const text = (v: number, as: 'angle' | 'length') => factText(v, as, unit, i18n.language);
  const angle = text((plan.beams[beam] as Beam).angle, 'angle');
  const possible = scansFor(shown);
  const scan = possible.includes(wantedScan) ? wantedScan : (possible[0] as Scan);
  const look: Look = {
    shown,
    beam,
    place,
    pair: isPair(group.kind),
    signal,
    height,
    per: 1 / sizeOf('length', unit),
    unit: unit.length,
    zoom,
  };
  // Two marks that are far enough apart to look between.
  const between =
    marks && Math.abs(marks[1] - marks[0]) > 1e-3
      ? ([Math.min(...marks), Math.max(...marks)] as [number, number])
      : null;
  const tofd = group.kind === 'tofd';
  const wall = scan === 'wall' ? wallScale(shown) : null;
  const here = wall?.wall[place * beams + beam] ?? NaN;
  /** The chosen strip at the chosen place, in words. */
  const stripText = () => {
    const { zone } = plan.beams[beam] as Beam;
    if (!zone) return null;
    const at = place * beams + beam;
    const shift = shown.scans.shift?.[at] ?? NaN;
    const kept = screen.contact[place] ?? 1;
    return [
      t('signals.stripZone', { from: text(zone.from, 'length'), to: text(zone.to, 'length') }),
      t('signals.stripEcho', { height: Math.round(shown.scans.top[at] as number) }),
      Number.isNaN(shift) ? '' : t('signals.stripShift', { shift: text(shift, 'length') }),
      kept < 1
        ? t('signals.stripLost', { lost: factText(project.signal.lost, 'level', unit, i18n.language) })
        : '',
    ].join(' ');
  };
  const share = (v: number) => percent(v, unit, i18n.language);
  // A cross-section made by steering, by stepping along the array, or by moving the probe has its own name.
  const across = { linear: 'linear', conventional: 'across' } as const;
  const nameOf = (s: Scan) =>
    s === 'sector'
      ? (across[group.kind as 'linear'] ?? s)
      : s !== 'along'
        ? s
        : tofd
          ? 'tofd'
          : runsAcross(group)
            ? 'crosswise'
            : s;
  const captionOf = () => {
    if (scan !== 'along') return scan;
    if (group.kind === 'through') return 'through';
    if (tofd) return scansBeam(group) ? 'parallel' : 'tofd';
    return scansBeam(group) ? 'moving' : runsAcross(group) ? 'crosswise' : scan;
  };
  const plot = 'flex min-h-52 flex-1 flex-col border-line bg-field @3xl:min-h-0';
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-panel px-2 py-1 text-xs">
        <label className="flex items-center gap-2">
          <span className="num min-w-36">
            {beams > 1
              ? t('signals.beam', { n: beam + 1, count: beams, angle })
              : t('signals.oneBeam', { angle })}
          </span>
          {beams > 1 && (
            <input
              type="range"
              className="h-4 w-24 accent-accent pointer-coarse:h-11"
              min={0}
              max={beams - 1}
              value={beam}
              onChange={(e) => useUi.setState({ beam: Number(e.target.value) })}
            />
          )}
        </label>
        <label className="flex items-center gap-2">
          <span className="num min-w-40">
            {t(runsAcross(group) ? 'signals.placeAcross' : 'signals.place', {
              at: text(alongOf(shown, place), 'length'),
            })}
          </span>
          <input
            type="range"
            className="h-4 w-24 accent-accent pointer-coarse:h-11"
            min={0}
            max={places - 1}
            value={place}
            onChange={(e) => useUi.setState({ place: Number(e.target.value) })}
          />
        </label>
        <label className="flex items-center gap-1">
          <span className="text-mute">{t('signals.axis')}</span>
          <select
            className="h-7 rounded border border-line bg-field px-1 pointer-coarse:h-11"
            value={axis}
            onChange={(e) => usePrefs.setState({ axis: e.target.value as PathAxis })}
          >
            {AXES.map((a) => (
              <option key={a} value={a}>
                {t(`signals.axes.${a}`)}
              </option>
            ))}
          </select>
        </label>
        {(between ?? zoom) && (
          <button
            className="min-h-7 rounded border border-line px-2 hover:border-accent pointer-coarse:min-h-11"
            onClick={() => useUi.setState(zoom ? { zoom: null } : { zoom: between })}
          >
            {t(zoom ? 'signals.zoomAll' : 'signals.zoomMarks')}
          </button>
        )}
        <div role="group" aria-label={t('signals.scans')} className="ms-auto flex flex-wrap gap-1">
          {possible.map((s) => (
            <button
              key={s}
              aria-pressed={s === scan}
              className={`min-h-7 rounded border px-2 pointer-coarse:min-h-11 ${s === scan ? 'border-accent bg-accent font-medium text-accent-ink' : 'border-line hover:border-accent'}`}
              onClick={() => useUi.setState({ scan: s })}
            >
              {t(`signals.scan.${nameOf(s)}`)}
            </button>
          ))}
        </div>
      </div>
      <div
        aria-busy={stale}
        className={`flex min-h-0 flex-1 flex-col overflow-auto @3xl:flex-row ${stale ? 'opacity-60' : ''}`}
      >
        {scan === 'list' ? (
          <Indications shown={shown} stale={stale} />
        ) : (
          <>
            {/* Plots do not mirror in right-to-left languages. */}
            <div dir="ltr" className={plot}>
              <AScan {...look} />
            </div>
            <div dir="ltr" className={`${plot} border-t @3xl:border-s @3xl:border-t-0`}>
              <ScanPlot scan={scan} {...look} />
            </div>
            <div
              tabIndex={0}
              className="shrink-0 overflow-auto border-t border-line bg-panel -outline-offset-2 @3xl:max-w-[45%] @3xl:border-s @3xl:border-t-0"
            >
              <Readings {...look} />
            </div>
          </>
        )}
      </div>
      <div className="border-t border-line bg-panel px-2 py-1 text-xs text-mute">
        <p>
          {t(`signals.caption.${captionOf()}`)}{' '}
          {needsFlat(group) &&
            (project.weld || group.look === 'along') &&
            t(group.look === 'along' ? 'signals.turned' : 'signals.flush')}{' '}
          {tofd && group.lateral === 'removed' && t('signals.lateralOff')} {t('signals.model')}{' '}
          <Trust of="echoes" />
        </p>
        {scan === 'strip' && (
          <p data-testid="strip" className="text-ink">
            {stripText()}
          </p>
        )}
        {wall?.least && (
          <p data-testid="wall" className="text-ink">
            {t('signals.wallLeast', {
              wall: text(wall.least.wall, 'length'),
              at: text(alongOf(shown, wall.least.place), 'length'),
              across: text((plan.beams[wall.least.beam] as Beam).entry[0], 'length'),
            })}{' '}
            {t('signals.wallHere', { wall: Number.isNaN(here) ? '–' : text(here, 'length') })}{' '}
            {wall.limit > 0 &&
              t('signals.wallUnder', { share: share(wall.under), limit: text(wall.limit, 'length') })}{' '}
            {wall.silent > 0 && t('signals.wallSilent', { share: share(wall.silent) })}
          </p>
        )}
        {(filled.length > 0 || lateral === 'interrupted') && (
          <details>
            <summary className="cursor-pointer">{t('signals.about')}</summary>
            <ul className="max-h-24 list-disc overflow-auto ps-5">
              {filled.map((f) => (
                <li key={f}>{t(`signals.filled.${f}`)}</li>
              ))}
              {lateral === 'interrupted' && <li>{t('signals.interrupted')}</li>}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}

export function SignalsPanel() {
  const tfm = useProject((s) => s.project.groups[activeIndex(s)]?.kind === 'tfm');
  return tfm ? (
    <section
      aria-label={i18next.t('tfm.label')}
      className="@container flex h-full min-h-0 flex-col overflow-auto"
    >
      <TfmPanel />
    </section>
  ) : (
    <EchoPanel />
  );
}

function EchoPanel() {
  const { t } = useTranslation();
  const state = useSignals();
  const project = useProject((s) => s.project);
  const active = useProject(activeIndex);
  useEffect(wantSignals, []);
  const shown = shownOf(state, active);
  const fresh = state.of === project && state.index === active;
  const mute = fresh && typeof state.result === 'string' ? state.result : null;
  const busy =
    state.progress === null
      ? t('signals.busy')
      : t('signals.busyShare', { share: Math.floor(state.progress * 100) });
  return (
    <section aria-label={t('signals.label')} className="@container flex h-full min-h-0 flex-col">
      {shown ? (
        <>
          <Panel shown={shown} stale={!fresh} />
          {!fresh && (
            <p role="status" className="border-t border-line bg-panel px-2 py-1 text-xs text-mute">
              {t('signals.old')} {busy}
            </p>
          )}
        </>
      ) : active < 0 ? (
        <p className="p-3 text-mute">{t('signals.noGroup')}</p>
      ) : mute ? (
        <p className="p-3 text-mute">{t(`signals.mute.${mute}`)}</p>
      ) : (
        <p role="status" className="p-3 text-mute">
          {busy}
        </p>
      )}
    </section>
  );
}
