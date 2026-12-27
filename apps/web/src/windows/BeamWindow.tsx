import { canSkewBeam, LIMITS, sizeOf } from '@ultrasim/core';
import { depths3, type Beam3, type Map3 } from '@ultrasim/physics';
import { paint } from '@ultrasim/render';
import { Dialog } from 'radix-ui';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { nearJob, sameJob, useBeam3, wantBeam3 } from '../workers/beam3d.ts';
import { plain, Window } from './Dialogs.tsx';
import { plansOf } from '../workers/plan.ts';
import { BAR, drawAxes, drawBar, inside, Plot } from '../Plot.tsx';
import { activeIndex, setField, useProject } from '../store.ts';
import { Trust } from '../Trust.tsx';
import { usePrefs, useUi } from '../ui.ts';
import { factText } from '../words.ts';

/** The lowest value with a colour, dB. */
const LOW = -30;
const MARK = '#ffb020';

/** One beam of the active group in space: an upright cut along it, and a level cut at a depth. */
export function BeamWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'beam3d');
  return (
    <Window
      open={open}
      className="top-[3vh] max-h-[94vh] !w-[min(76rem,calc(100vw-2rem))] overflow-auto"
      title={<Dialog.Title className="text-lg font-semibold">{t('beam3d.title')}</Dialog.Title>}
    >
      <Field />
      <div className="mt-4 flex justify-end">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </Window>
  );
}

function Slider(props: {
  label: string;
  text: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  /** Changes the project: one pull of the slider is one step to undo. */
  stored?: boolean;
}) {
  const { label, text, onChange, stored, ...range } = props;
  const { beginDrag, endDrag } = useProject.getState();
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="flex justify-between gap-2">
        {label} <bdi className="num">{text}</bdi>
      </span>
      <input
        type="range"
        className="w-full accent-(--color-accent) pointer-coarse:h-11"
        aria-valuetext={text}
        {...range}
        {...(stored && {
          onPointerDown: (e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            beginDrag();
          },
          onLostPointerCapture: endDrag,
        })}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function Field() {
  const { t, i18n } = useTranslation();
  const project = useProject((s) => s.project);
  const active = useProject(activeIndex);
  const unit = usePrefs((s) => s.unit);
  const first = useUi((s) => s.beam);
  const [chosen, setBeam] = useState(first);
  const [deep, setDepth] = useState<number | null>(null);
  const { got, of, want } = useBeam3();
  const group = project.groups[active];
  const plan = plansOf(project)[active];
  const beam = Math.min(chosen, (plan?.beams.length ?? 1) - 1);
  const line = plan?.beams[beam];
  const reach = line ? depths3(line) : null;
  const start = reach && line ? Math.min(reach.most, focusDepth(line) ?? reach.wall ?? reach.most) : 0;
  const depth = Math.min(reach?.most ?? 0, deep ?? start);
  const skews = !!group && canSkewBeam(group);
  useEffect(() => wantBeam3({ beam, depth }), [project, active, beam, depth]);

  const length = (v: number) => factText(v, 'length', unit, i18n.language);
  // Adding zero turns -0 into 0.
  const angle = (v: number) => factText(Math.round(v * 10) / 10 + 0, 'angle', unit, i18n.language);
  if (!group || !line || !reach) return <p className="mt-3 text-base">{t('beam3d.none.noBeams')}</p>;
  const busy = !sameJob(want, of);
  const seen = got && typeof got === 'object' && nearJob(want, of) ? got : null;
  return (
    <>
      <p className="mt-1 max-w-prose text-base text-mute">{t('beam3d.intro')}</p>
      <div className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-3">
        <Slider
          label={t('beam3d.beam')}
          text={t('signals.beam', {
            n: beam + 1,
            count: plan?.beams.length ?? 0,
            angle: angle(line.angle),
          })}
          min={0}
          max={(plan?.beams.length ?? 1) - 1}
          step={1}
          value={beam}
          onChange={setBeam}
        />
        <Slider
          label={t('beam3d.depth')}
          text={length(depth)}
          min={1e-3}
          max={reach.most}
          step={1e-4}
          value={depth}
          onChange={setDepth}
        />
        {skews ? (
          <Slider
            label={t('beam3d.steer')}
            text={angle(group.steer)}
            min={LIMITS['group.steer'][0]}
            max={LIMITS['group.steer'][1]}
            step={1}
            value={group.steer}
            stored
            onChange={(v) => {
              const store = useProject.getState();
              store.change(setField(store.project, 'group.steer', v));
            }}
          />
        ) : (
          <p className="text-mute">{t('beam3d.oneRow')}</p>
        )}
      </div>
      <p role="status" className="mt-2 min-h-5">
        {busy
          ? t('beam3d.busy')
          : typeof got === 'string'
            ? got === 'failed'
              ? t('message.failed')
              : t(`beam3d.none.${got}`)
            : ''}
      </p>
      {seen && (
        <div className={busy ? 'opacity-60' : ''} aria-busy={busy}>
          <Pictures seen={seen} />
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 sm:grid-cols-[1fr_auto_1fr_auto]">
            <Fact label={t('beam3d.angle')}>{angle(seen.angle)}</Fact>
            <Fact label={t('beam3d.along')}>
              {seen.along === null ? t('beam3d.wider') : length(seen.along)}
            </Fact>
            <Fact label={t('beam3d.skew')}>{angle(seen.skew)}</Fact>
            <Fact label={t('beam3d.across')}>
              {seen.across === null ? t('beam3d.wider') : length(seen.across)}
            </Fact>
          </dl>
          <ul className="mt-3 max-w-prose list-disc space-y-1 ps-5">
            {seen.limit !== null && skews && (
              <li className={Math.abs(seen.asked.steer) > seen.limit ? 'text-gap' : 'text-mute'}>
                {t('beam3d.limit', { angle: angle(seen.limit) })}
              </li>
            )}
            {group.skew !== 0 && (
              <li className="text-mute">{t('beam3d.turned', { angle: angle(group.skew) })}</li>
            )}
            {'od' in project.part && <li className="text-mute">{t('beam3d.round')}</li>}
            {seen.wall !== null && reach.most > seen.wall * 1.01 && (
              <li className="text-mute">{t('beam3d.folded')}</li>
            )}
            <li className="text-mute">{t('beam3d.near')}</li>
            <li className="text-mute">
              {t('beam3d.model')} <Trust of="space" />
            </li>
          </ul>
        </div>
      )}
    </>
  );
}

const focusDepth = ({ focus, angle }: { focus: number | null; angle: number }) =>
  focus === null ? null : focus * Math.cos((angle * Math.PI) / 180);

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="text-mute">{label}</dt>
    <dd className="num text-end">
      <bdi>{children}</bdi>
    </dd>
  </>
);

function Pictures({ seen }: { seen: Beam3 }) {
  const { t } = useTranslation();
  const { side, level, asked, wall } = seen;
  const lines = useMemo(() => {
    const own: [number, boolean][] = [];
    if (wall) for (let z = wall; z < side.y0 + (side.ny - 0.5) * side.dy; z += wall) own.push([z, false]);
    return [...own, [asked.depth, true] as [number, boolean]];
  }, [side, asked, wall]);
  return (
    <div className="mt-2 grid gap-4 lg:grid-cols-2">
      <Cut
        title={t('beam3d.side')}
        map={side}
        across={t('beam3d.way')}
        down={t('axis.depth')}
        lines={lines}
      />
      <Cut title={t('beam3d.level')} map={level} across={t('beam3d.forwards')} down={t('beam3d.sideways')} />
    </div>
  );
}

/** One cut, with the same scale both ways. The thin line is where an echo falls to half. */
function Cut(props: { title: string; map: Map3; across: string; down: string; lines?: [number, boolean][] }) {
  const { title, map, across, down, lines } = props;
  const unit = usePrefs((s) => s.unit);
  const palette = usePrefs((s) => s.palette);
  const per = 1 / sizeOf('length', unit);
  const image = useMemo(
    () => {
      const value = map.dB.map((v) => Math.max(0, 100 * (1 - v / LOW)));
      return paint({ width: map.nx, height: map.ny, value }, 'echo');
    },
    // The palette is read when the picture is painted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, palette],
  );
  const draw = useCallback(
    (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => {
      const box = inside(w, h, BAR);
      const [x0, y0] = [map.x0 - map.dx / 2, map.y0 - map.dy / 2];
      const [wide, high] = [map.nx * map.dx, map.ny * map.dy];
      const scale = Math.min(box.w / wide, box.h / high);
      const f = { ...box, w: wide * scale, h: high * scale };
      g.clearRect(0, 0, w, h);
      g.imageSmoothingEnabled = true;
      g.drawImage(image, f.x, f.y, f.w, f.h);
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5;
      g.beginPath();
      edge(map, -6, (i, j) => [f.x + (i + 0.5) * map.dx * scale, f.y + (j + 0.5) * map.dy * scale], g);
      g.stroke();
      for (const [z, own] of lines ?? []) {
        const y = f.y + (z - y0) * scale;
        g.strokeStyle = own ? MARK : '#a3afbc';
        g.setLineDash(own ? [6, 4] : []);
        g.beginPath();
        g.moveTo(f.x, y);
        g.lineTo(f.x + f.w, y);
        g.stroke();
      }
      g.setLineDash([]);
      drawBar(g, f, f.x + f.w + BAR, color, false, [
        [1, '0 dB'],
        [1 - 6 / -LOW, '-6'],
        [0.5, String(LOW / 2)],
        [0, String(LOW)],
      ]);
      drawAxes(
        g,
        f,
        color,
        { from: x0 * per, to: (x0 + wide) * per, title: `${across}, ${unit.length}` },
        { from: y0 * per, to: (y0 + high) * per, title: `${down}, ${unit.length}` },
        false,
      );
    },
    [image, map, lines, per, unit.length, across, down],
  );
  return (
    <figure className="flex min-w-0 flex-col">
      <figcaption className="font-medium">{title}</figcaption>
      <div dir="ltr" className="flex h-80 rounded bg-field">
        <Plot label={title} paint={draw} onPoint={() => {}} />
      </div>
    </figure>
  );
}

/** Line of one height through a map: straight pieces in each square of four neighbours. */
function edge(
  { dB, nx, ny }: Map3,
  level: number,
  at: (i: number, j: number) => readonly [number, number],
  g: CanvasRenderingContext2D,
) {
  const v = (i: number, j: number) => (dB[i + j * nx] as number) - level;
  for (let j = 0; j + 1 < ny; j++)
    for (let i = 0; i + 1 < nx; i++) {
      const corners = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ] as const;
      const hits = corners.flatMap(([a, b], k) => {
        const [c, d] = corners[(k + 1) % 4] as readonly [number, number];
        const [p, q] = [v(a, b), v(c, d)];
        if (p < 0 === q < 0) return [];
        const s = p / (p - q);
        return [at(a + s * (c - a), b + s * (d - b))];
      });
      for (let k = 0; k + 1 < hits.length; k += 2) {
        g.moveTo(...(hits[k] as [number, number]));
        g.lineTo(...(hits[k + 1] as [number, number]));
      }
    }
}
