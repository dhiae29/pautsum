import { sizeOf } from '@ultrasim/core';
import type { WaveField } from '@ultrasim/physics';
import { drawFlaws, metalPath, paint, toScreen } from '@ultrasim/render';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { BAR, drawAxes, drawBar, inside, Plot } from './Plot.tsx';
import { activeIndex, useProject } from './store.ts';
import { frameView } from './TfmPanel.tsx';
import { useExam } from './exam.ts';
import { Trust } from './Trust.tsx';
import { usePrefs } from './ui.ts';
import { pauseWave, runWave, setWaveField, stopWave, useWaves, waveKey } from './wave.ts';
import { factText, steadyText } from './words.ts';

const FIELDS: WaveField[] = ['speed', 'L', 'T'];

export function WavePanel() {
  const { t, i18n } = useTranslation();
  const exam = useExam((s) => s.running);
  const unit = usePrefs((s) => s.unit);
  const project = useProject((s) => s.project);
  const index = useProject(activeIndex);
  const group = project.groups[index];
  const { state, exact, field, info, frame, top, check, key } = useWaves();
  const busy = state === 'running' || state === 'paused';
  const length = (v: number) => factText(v, 'length', unit, i18n.language);
  const button = 'rounded border border-line px-2 py-1 hover:border-accent pointer-coarse:min-h-11';
  return (
    <section aria-label={t('wave.label')} className="@container flex h-full min-h-0 flex-col overflow-auto">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
        <button className={button} disabled={!group} onClick={() => runWave(project, index, false)}>
          {t('wave.preview')}
        </button>
        <button className={button} disabled={!group} onClick={() => runWave(project, index, true)}>
          {t('wave.exact')}
        </button>
        {busy && (
          <button className={button} onClick={() => pauseWave(state === 'running')}>
            {t(state === 'running' ? 'wave.pause' : 'wave.play')}
          </button>
        )}
        {busy && (
          <button className={button} onClick={stopWave}>
            {t('wave.stop')}
          </button>
        )}
        <div role="radiogroup" aria-label={t('wave.fieldLabel')} className="ms-auto flex gap-1">
          {FIELDS.map((f) => (
            <button
              key={f}
              role="radio"
              aria-checked={f === field}
              className={`${button} ${f === field ? 'border-accent bg-accent/15' : ''}`}
              onClick={() => setWaveField(f)}
            >
              {t(`wave.field.${f}`)}
            </button>
          ))}
        </div>
      </div>
      {state === 'idle' && <p className="max-w-prose p-3 text-mute">{t('wave.idle')}</p>}
      {state !== 'idle' && !busy && state !== 'done' && (
        <p className="p-3 text-mute">{t(`wave.mute.${state}`)}</p>
      )}
      {exam && <p className="p-3 text-gap">{t('exam.wave')}</p>}
      {info && frame && (
        <div className="flex min-h-64 flex-1">
          <WavePlot name={group?.name ?? ''} field={field} values={frame.values} top={top} />
        </div>
      )}
      {info && (
        <div className="shrink-0 space-y-1 border-t border-line p-2 text-sm">
          {group && key !== waveKey(project, index) && <p className="text-gap">{t('wave.old')}</p>}
          <p>
            {t('wave.time', {
              now: steadyText((frame?.step ?? 0) * info.dt, 'time', unit, 2, i18n.language),
              end: steadyText(info.steps * info.dt, 'time', unit, 1, i18n.language),
              unit: unit.time,
            })}
            {frame &&
              frame.seconds > 0 &&
              ` ${t('wave.rate', {
                rate: steadyText((frame.step * info.dt) / frame.seconds, 'time', unit, 2, i18n.language),
                unit: unit.time,
              })}`}
          </p>
          {exact && <progress className="w-full" max={info.steps} value={frame?.step ?? 0} />}
          <p>
            {t('wave.beam', {
              angle: factText(info.angle, 'angle', unit, i18n.language),
              wave: info.wave,
            })}
          </p>
          <p>
            {info.on === 'gpu'
              ? t('wave.on.gpu')
              : t('wave.on.processor', { width: length(info.nx * info.h), depth: length(info.nz * info.h) })}
          </p>
          {check && (
            <p>
              {t(check.soft ? 'wave.checkSoft' : 'wave.check', { share: (check.differ * 100).toFixed(4) })}
            </p>
          )}
          {info.tooSmall.length > 0 && (
            <p className="text-gap">{t('wave.tooSmall', { names: info.tooSmall.join(', ') })}</p>
          )}
          <p className="text-mute">{t(field === 'speed' ? 'wave.scaleSpeed' : 'wave.scaleSigned')}</p>
          <p className="text-mute">{t('wave.model', { points: info.points, cell: length(info.h) })}</p>
          <p className="text-mute">
            {t('wave.twoD')} <Trust of="wave" />
          </p>
        </div>
      )}
    </section>
  );
}

function WavePlot(props: { name: string; field: WaveField; values: Float32Array; top: number }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const project = useProject((s) => s.project);
  const info = useWaves((s) => s.info);
  const { name, field, values, top } = props;
  const per = 1 / sizeOf('length', unit);
  const unitText = unit.length;
  const signed = field !== 'speed';
  const image = useMemo(() => {
    if (!info) return null;
    const scale = top > 0 ? 100 / top : 0;
    return paint(
      { width: info.nx, height: info.nz, value: Float32Array.from(values, (v) => v * scale) },
      signed ? 'wave' : 'echo',
    );
  }, [info, values, top, signed]);
  const paintPlot = useCallback(
    (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => {
      if (!info || !image) return;
      const f = inside(w, h, BAR);
      const box = {
        left: info.origin[0] - info.h / 2,
        top: info.origin[1] - info.h / 2,
        width: info.nx,
        height: info.nz,
        pixel: info.h,
      };
      const view = frameView(box, f);
      const [x1, z1] = [box.left, box.top];
      const [x2, z2] = [x1 + info.nx * info.h, z1 + info.nz * info.h];
      const [sx1, sy1] = toScreen(view, [x1, z1]);
      const [sx2, sy2] = toScreen(view, [x2, z2]);
      g.save();
      g.beginPath();
      g.rect(sx1, sy1, sx2 - sx1, sy2 - sy1);
      g.clip();
      g.imageSmoothingEnabled = true;
      g.drawImage(image, sx1, sy1, sx2 - sx1, sy2 - sy1);
      g.strokeStyle = '#a3afbc';
      g.lineWidth = 1;
      g.stroke(metalPath(project, view));
      drawFlaws(g, project, view, color, -1, true);
      g.restore();
      drawBar(g, { ...f, y: sy1, h: sy2 - sy1 }, w, color, signed);
      drawAxes(
        g,
        { x: sx1, y: sy1, w: sx2 - sx1, h: sy2 - sy1 },
        color,
        { from: x1 * per, to: x2 * per, title: `${t('axis.index')}, ${unitText}` },
        { from: z1 * per, to: z2 * per, title: `${t('axis.depth')}, ${unitText}` },
        false,
      );
    },
    [info, image, project, per, unitText, signed, t],
  );
  return <Plot label={t('wave.plotLabel', { name })} paint={paintPlot} onPoint={() => {}} />;
}
