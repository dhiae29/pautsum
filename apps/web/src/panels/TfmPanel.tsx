import { CHOICES, sizeOf, type Group, type Project } from '@ultrasim/core';
import type { Mute, TfmMaps } from '@ultrasim/physics';
import { drawFlaws, echoColor, metalPath, paint, toScreen, type View } from '@ultrasim/render';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { NumberField } from '../NumberField.tsx';
import { drawAxes, inside, Plot, BAR, type Frame } from '../Plot.tsx';
import { activeIndex, setField, useProject } from '../store.ts';
import { mapsKey, pictureKey, shownGroups, targetOf, useTfm, wantTfm } from '../workers/tfm.ts';
import type { Picture } from '../workers/tfm.worker.ts';
import { Trust } from '../Trust.tsx';
import { usePrefs, useUi } from '../ui.ts';
import { factText } from '../words.ts';

/** Lines over a picture. The echo colours are the same in both themes, so these are too. */
const MARK = '#ffb020';

type Show = ReturnType<typeof useUi.getState>['tfm']['show'];

/** A small drawing of a path set: the probe on the left, the back wall below, the place in the middle. */
function PathDrawing({ name }: { name: string }) {
  const [there, back] = name.split('-') as [string, string];
  const [W, H] = [64, 30];
  const probe = [6, 4] as const;
  const place = [40, 15] as const;
  // A way with two legs goes by the back wall, half way along.
  const way = (legs: string, from: readonly number[], to: readonly number[]) =>
    legs.length === 1
      ? [from, to]
      : [from, [((from[0] as number) + (to[0] as number)) / 2 + (to === place ? -4 : 4), H - 2], to];
  const legsOf = (legs: string, from: readonly number[], to: readonly number[], color: string) => {
    const points = way(legs, from, to);
    return [...legs].map((w, i) => (
      <line
        key={`${color}${i}`}
        x1={points[i]?.[0]}
        y1={points[i]?.[1]}
        x2={points[i + 1]?.[0]}
        y2={points[i + 1]?.[1]}
        stroke={color}
        strokeWidth={1.5}
        // Longitudinal legs are drawn full, shear legs broken.
        strokeDasharray={w === 'T' ? '3 2' : undefined}
      />
    ));
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" className="shrink-0">
      <line x1={0} y1={2} x2={W} y2={2} stroke="currentColor" strokeOpacity={0.4} />
      <line x1={0} y1={H - 2} x2={W} y2={H - 2} stroke="currentColor" strokeOpacity={0.4} />
      {legsOf(there, probe, place, 'var(--color-accent)')}
      {legsOf(back, place, [probe[0] + 4, probe[1]], 'currentColor')}
      <rect x={probe[0] - 4} y={0} width={12} height={4} fill="currentColor" />
      <circle cx={place[0]} cy={place[1]} r={2} fill={MARK} />
    </svg>
  );
}

/** Where the frame stands in its plot, with the same scale both ways. */
export function frameView(
  p: { left: number; top: number; width: number; height: number; pixel: number },
  f: Frame,
): View {
  const [w, h] = [p.width * p.pixel, p.height * p.pixel];
  const scale = Math.min(f.w / w, f.h / h);
  return {
    scale,
    x: f.x + (f.w - w * scale) / 2 - p.left * scale,
    y: f.y + (f.h - h * scale) / 2 - p.top * scale,
  };
}

/** Values of a lattice as a picture, NaN clear. */
function latticePicture(values: Float32Array, nx: number, nz: number, percent: (v: number) => number) {
  return paint(
    { width: nx, height: nz, value: Float32Array.from(values, (v) => (Number.isNaN(v) ? NaN : percent(v))) },
    'echo',
  );
}

/** The colour bar with its own numbers. */
function drawScale(
  g: CanvasRenderingContext2D,
  f: Frame,
  w: number,
  color: (n: string) => string,
  labels: [number, string][],
) {
  const x = w - BAR + 12;
  for (let i = 0; i < f.h; i++) {
    g.fillStyle = echoColor(100 * (1 - i / f.h));
    g.fillRect(x, f.y + i, 10, 1.5);
  }
  g.fillStyle = color('mute');
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  for (const [share, text] of labels) g.fillText(text, x + 13, f.y + (1 - share / 100) * f.h);
}

function TfmPlot(props: {
  project: Project;
  group: Group;
  picture: Picture;
  show: Show;
  maps: TfmMaps | null;
}) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { project, group, picture, show, maps } = props;
  const per = 1 / sizeOf('length', unit);
  const unitText = unit.length;
  const gain = group.method === 'pci' ? 1 : 10 ** (group.gain / 20);
  const image = useMemo(() => {
    if (show === 'picture')
      return paint(
        {
          width: picture.width,
          height: picture.height,
          value: picture.percent.map((v) => v * gain),
        },
        'echo',
      );
    if (!maps) return null;
    const { nx, nz } = maps.lattice;
    if (show === 'sensitivity')
      return latticePicture(maps.sensitivity, nx, nz, (dB) => 100 + (100 * dB) / 30);
    const most = Math.max(...maps.width.filter((v) => !Number.isNaN(v)), 1e-3);
    return latticePicture(maps.width, nx, nz, (v) => 100 * (1 - v / most));
  }, [picture, show, maps, gain]);
  const paintPlot = useCallback(
    (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => {
      const f = inside(w, h, BAR);
      const view = frameView(picture, f);
      const [x1, z1] = [picture.left, picture.top];
      const [x2, z2] = [x1 + picture.width * picture.pixel, z1 + picture.height * picture.pixel];
      const [sx1, sy1] = toScreen(view, [x1, z1]);
      const [sx2, sy2] = toScreen(view, [x2, z2]);
      g.save();
      g.beginPath();
      g.rect(sx1, sy1, sx2 - sx1, sy2 - sy1);
      g.clip();
      g.fillStyle = echoColor(0);
      g.fillRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
      if (image) {
        if (show === 'picture') {
          g.imageSmoothingEnabled = false;
          g.drawImage(image, sx1, sy1, sx2 - sx1, sy2 - sy1);
        } else if (maps) {
          // Lattice places are the middles of the picture's pixels.
          const { x0, z0, dx, dz, nx, nz } = maps.lattice;
          const [a, b] = toScreen(view, [x0 - dx / 2, z0 - dz / 2]);
          const [c, d] = toScreen(view, [x0 + (nx - 0.5) * dx, z0 + (nz - 0.5) * dz]);
          g.imageSmoothingEnabled = true;
          g.drawImage(image, a, b, c - a, d - b);
        }
      }
      g.strokeStyle = '#a3afbc';
      g.lineWidth = 1;
      g.stroke(metalPath(project, view));
      drawFlaws(g, project, view, color, -1, true);
      const mark = show === 'picture' ? picture.reference : maps?.grid?.at;
      if (mark) {
        const [mx, my] = toScreen(view, mark);
        g.strokeStyle = MARK;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(mx - 6, my);
        g.lineTo(mx + 6, my);
        g.moveTo(mx, my - 6);
        g.lineTo(mx, my + 6);
        g.stroke();
      }
      g.restore();
      const most = maps ? Math.max(...maps.width.filter((v) => !Number.isNaN(v)), 1e-3) : 0;
      const n = (v: number) => factText(v, 'length', unit, i18n.language);
      drawScale(
        g,
        { ...f, y: sy1, h: sy2 - sy1 },
        w,
        color,
        show === 'picture'
          ? [
              [100, '100'],
              [80, '80'],
              [50, '50'],
              [0, '0 %'],
            ]
          : show === 'sensitivity'
            ? [
                [100, '0 dB'],
                [50, '-15'],
                [0, '-30'],
              ]
            : [
                [100, n(0)],
                [50, n(most / 2)],
                [0, n(most)],
              ],
      );
      drawAxes(
        g,
        { x: sx1, y: sy1, w: sx2 - sx1, h: sy2 - sy1 },
        color,
        { from: x1 * per, to: x2 * per, title: `${t('axis.index')}, ${unitText}` },
        { from: z1 * per, to: z2 * per, title: `${t('axis.depth')}, ${unitText}` },
        false,
      );
    },
    [picture, image, show, maps, project, per, unit, unitText, i18n.language, t],
  );
  const label = {
    picture: 'pictureLabel',
    sets: 'pictureLabel',
    sensitivity: 'sensitivityLabel',
    spot: 'spotLabel',
  } as const;
  return (
    <Plot
      label={t(`tfm.${label[show]}`, { name: group.name, paths: group.paths })}
      paint={paintPlot}
      onPoint={() => {}}
    />
  );
}

/** The highest pixel of a picture, with its place. */
function highestOf(p: Picture) {
  let best = 0;
  let most = -Infinity;
  p.percent.forEach((v, i) => (v > most ? ((most = v), (best = i)) : 0));
  return {
    value: p.percent[best] ?? 0,
    x: p.left + ((best % p.width) + 0.5) * p.pixel,
    z: p.top + (Math.floor(best / p.width) + 0.5) * p.pixel,
  };
}

function PathSets({ group, maps }: { group: Group; maps: TfmMaps | null }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const levels = new Map(maps?.sets.map((s) => [s.name, s.level]));
  return (
    <div className="min-h-0 flex-1 overflow-auto p-2">
      <p className="mb-2 max-w-prose text-xs text-mute">{t('tfm.setsText')}</p>
      <div
        role="radiogroup"
        aria-label={t('field.group.paths')}
        className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-1"
      >
        {CHOICES['group.paths'].map((name) => {
          const level = levels.get(name);
          const chosen = name === group.paths;
          return (
            <button
              key={name}
              role="radio"
              aria-checked={chosen}
              className={`flex items-center gap-2 rounded border px-2 py-1 text-start pointer-coarse:min-h-11 ${chosen ? 'border-accent bg-accent/15' : 'border-line hover:border-accent'}`}
              onClick={() => {
                const { project, change } = useProject.getState();
                change(setField(project, 'group.paths', name));
              }}
            >
              <PathDrawing name={name} />
              <span className="flex flex-col">
                <span className="num font-medium">{name}</span>
                <span className="num text-xs text-mute">
                  {level === undefined || !Number.isFinite(level)
                    ? '—'
                    : t('tfm.setLevel', { level: factText(level, 'level', unit, i18n.language) })}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TfmPanel() {
  const { t, i18n } = useTranslation();
  const project = useProject((s) => s.project);
  const active = useProject(activeIndex);
  const unit = usePrefs((s) => s.unit);
  const ui = useUi((s) => s.tfm);
  const state = useTfm();
  useEffect(wantTfm, []);
  const group = project.groups[active] as Group;
  const others = project.groups.flatMap((g, i) => (g.kind === 'tfm' && i !== active ? [i] : []));
  const indices = shownGroups(project, active);
  const mapsState = state.maps;
  const target = targetOf(project);
  const mapsFresh = mapsState?.key === mapsKey(project, active, target);
  const maps = mapsState && typeof mapsState.result !== 'string' ? mapsState.result : null;
  const length = (v: number) => factText(v, 'length', unit, i18n.language);
  const set = (tfm: Partial<typeof ui>) => useUi.setState({ tfm: { ...ui, ...tfm } });
  const busy = (share: number | null, key: 'busy' | 'busyMaps') =>
    share === null
      ? t('tfm.busy')
      : t(key === 'busy' ? 'tfm.busyShare' : 'tfm.busyMaps', { share: Math.floor(share * 100) });
  const showMaps = ui.show !== 'picture';
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-panel px-2 py-1 text-xs">
        <div role="group" aria-label={t('tfm.views')} className="flex flex-wrap gap-1">
          {(['picture', 'sets', 'sensitivity', 'spot'] as const).map((s) => (
            <button
              key={s}
              aria-pressed={s === ui.show}
              className={`min-h-7 rounded border px-2 pointer-coarse:min-h-11 ${s === ui.show ? 'border-accent bg-accent font-medium text-accent-ink' : 'border-line hover:border-accent'}`}
              onClick={() => set({ show: s })}
            >
              {t(`tfm.show.${s}`)}
            </button>
          ))}
        </div>
        {(ui.show === 'sets' || ui.show === 'sensitivity') && (
          <label className="flex items-center gap-1">
            {t('tfm.target')}
            <select
              className="h-7 rounded border border-line bg-field px-1"
              value={ui.flat ? 'flat' : 'hole'}
              onChange={(e) => set({ flat: e.target.value === 'flat' })}
            >
              <option value="hole">{t('tfm.targetHole')}</option>
              <option value="flat">{t('tfm.targetFlat')}</option>
            </select>
            {ui.flat && (
              <input
                type="number"
                aria-label={t('tfm.angle')}
                className="h-7 w-16 rounded border border-line bg-field px-1"
                min={0}
                max={180}
                value={ui.angle}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 0 && v <= 180) set({ angle: v });
                }}
              />
            )}
          </label>
        )}
        {ui.show === 'picture' && others.length > 0 && (
          <label className="ms-auto flex items-center gap-1">
            {t('tfm.compare')}
            <select
              className="h-7 rounded border border-line bg-field px-1"
              value={ui.compare ?? ''}
              onChange={(e) => set({ compare: e.target.value === '' ? null : Number(e.target.value) })}
            >
              <option value="">{t('tfm.compareNone')}</option>
              {others.map((i) => (
                <option key={i} value={i}>
                  {project.groups[i]?.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {ui.show === 'sets' ? (
        <PathSets group={group} maps={maps} />
      ) : (
        <div className="flex flex-1 flex-col @3xl:flex-row">
          {(ui.show === 'picture' ? indices : [active]).map((i) => {
            const g = project.groups[i] as Group;
            const have = state.pictures[i];
            const fresh = have?.key === pictureKey(project, i);
            const picture = have && typeof have.result !== 'string' ? have.result : null;
            const mute = fresh && typeof have?.result === 'string' ? have.result : null;
            return (
              <div
                key={i}
                dir="ltr"
                aria-busy={!fresh}
                className={`flex min-h-52 flex-1 flex-col bg-field ${fresh ? '' : 'opacity-60'}`}
              >
                {indices.length > 1 && ui.show === 'picture' && (
                  <p className="px-2 pt-1 text-xs font-medium">{g.name}</p>
                )}
                {picture ? (
                  <TfmPlot
                    project={project}
                    group={g}
                    picture={picture}
                    show={ui.show}
                    maps={showMaps ? maps : null}
                  />
                ) : (
                  <p role="status" className="p-3 text-mute">
                    {mute
                      ? t('tfm.mute', {
                          why: t(mute === 'failed' ? 'signals.mute.failed' : `signals.mute.${mute as Mute}`),
                        })
                      : busy(state.progress, 'busy')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      <Caption
        project={project}
        group={group}
        maps={showMaps ? maps : null}
        mapsBusy={showMaps && !mapsFresh}
        length={length}
      />
    </>
  );
}

function Caption(props: {
  project: Project;
  group: Group;
  maps: TfmMaps | null;
  mapsBusy: boolean;
  length: (v: number) => string;
}) {
  const { t, i18n } = useTranslation();
  const { project, group, maps, mapsBusy, length } = props;
  const unit = usePrefs((s) => s.unit);
  const ui = useUi((s) => s.tfm);
  const state = useTfm();
  const active = useProject(activeIndex);
  const have = state.pictures[active];
  const picture = have && typeof have.result !== 'string' ? have.result : null;
  const gain = group.method === 'pci' ? 1 : 10 ** (group.gain / 20);
  const top = picture && highestOf(picture);
  const limit = project.plan.gridLimit;
  const level = (v: number) => factText(v, 'level', unit, i18n.language);
  return (
    <div className="shrink-0 border-t border-line bg-panel px-2 py-1 text-xs text-mute">
      {mapsBusy && (
        <p role="status">{t('tfm.busyMaps', { share: Math.floor((state.mapsProgress ?? 0) * 100) })}</p>
      )}
      {ui.show === 'picture' && picture && top && (
        <>
          <p>
            {t('tfm.highest', { value: Math.round(top.value * gain), x: length(top.x), z: length(top.z) })}{' '}
            {group.method === 'pci'
              ? t('tfm.phase')
              : picture.reference
                ? t('tfm.reference', { diameter: length(project.signal.hole) })
                : t('tfm.noReference')}
          </p>
          <p>
            {t(`tfm.on.${picture.on}`, { seconds: picture.seconds.toFixed(1) })}{' '}
            {t('tfm.parts', {
              plan: picture.parts[0].toFixed(1),
              data: picture.parts[1].toFixed(1),
              sum: picture.parts[2].toFixed(1),
            })}{' '}
            {picture.check !== null && t('tfm.check', { share: (100 * picture.check).toPrecision(2) })}
          </p>
          <p>
            {t(`tfm.method.${group.method}`)} {group.envelope === 'off' && t('tfm.wave')} {t('tfm.model')}{' '}
            <Trust of="tfm" />
          </p>
          {group.wedge && (group.leanOff !== 0 || group.heightOff !== 0 || picture.found) && (
            <p data-testid="stand" className="text-ink">
              {t('tfm.stand', {
                lean: factText(group.leanOff, 'angle', unit, i18n.language),
                height: length(group.heightOff),
              })}{' '}
              {picture.found
                ? t('tfm.found', {
                    angle: factText(picture.found.angle, 'angle', unit, i18n.language),
                    height: length(picture.found.height),
                  })
                : t('tfm.notFound')}
            </p>
          )}
        </>
      )}
      {ui.show === 'sensitivity' && (
        <p>{t('tfm.sensitivityText', { target: ui.flat ? t('tfm.targetFlat') : t('tfm.targetHole') })}</p>
      )}
      {ui.show === 'spot' && maps && (
        <>
          <p>{t('tfm.spotText')}</p>
          <SmallestSpot maps={maps} length={length} />
        </>
      )}
      {(ui.show === 'spot' || ui.show === 'sensitivity') && maps?.grid && (
        <div className="mt-1">
          <p data-testid="grid-check">
            {t('tfm.grid', {
              pixel: length(group.pixel),
              loss: level(maps.grid.loss),
              x: length(maps.grid.at[0]),
              z: length(maps.grid.at[1]),
            })}{' '}
            {t('tfm.gridLimit', {
              limit: level(limit),
              side: t(maps.grid.loss <= limit ? 'tfm.under' : 'tfm.over'),
            })}
          </p>
          <div className="max-w-80">
            <NumberField field="plan.gridLimit" />
          </div>
          <p>{t('tfm.limitText')}</p>
        </div>
      )}
      {ui.show !== 'picture' && (
        <p>
          {t('tfm.mapsModel')} {group.method !== 'tfm' && t('tfm.mapsFor')}
        </p>
      )}
    </div>
  );
}

function SmallestSpot({ maps, length }: { maps: TfmMaps; length: (v: number) => string }) {
  const { t } = useTranslation();
  let best = -1;
  maps.width.forEach((w, i) => {
    const a = w * (maps.height[i] as number);
    if (!Number.isNaN(a) && (best < 0 || a < (maps.width[best] as number) * (maps.height[best] as number)))
      best = i;
  });
  if (best < 0) return null;
  const { x0, z0, dx, dz, nx } = maps.lattice;
  return (
    <p>
      {t('tfm.spotAt', {
        width: length(maps.width[best] as number),
        height: length(maps.height[best] as number),
        x: length(x0 + (best % nx) * dx),
        z: length(z0 + Math.floor(best / nx) * dz),
      })}
    </p>
  );
}
