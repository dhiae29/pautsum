import { cutStl, readStl, type Axis, type Mesh } from '@ultrasim/core';
import { Dialog } from 'radix-ui';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { plain, Window } from './Dialogs.tsx';
import { pickFile } from './files.ts';
import { Choice } from './form.tsx';
import i18n from './i18n/index.ts';
import { putPart } from './library.ts';
import { say, usePrefs, useUi } from './ui.ts';
import { factText } from './words.ts';

/** The mesh that is open. It is not kept: only the outline goes into the project. */
const useMesh = create<{ mesh: Mesh | null; name: string }>()(() => ({ mesh: null, name: '' }));

/** Metres in one unit. An STL file does not say its unit. */
const SIZES = { mm: 1e-3, cm: 1e-2, m: 1, in: 0.0254 } as const;
type Size = keyof typeof SIZES;
const AXES = ['X', 'Y', 'Z'] as const;

export function openStl() {
  pickFile('.stl', async (file) => {
    const mesh = file.size > 300_000_000 ? 'tooLarge' : readStl(await file.arrayBuffer());
    if (typeof mesh === 'string') return say(i18n.t(`stl.${mesh}`), true);
    useMesh.setState({ mesh, name: file.name });
    useUi.setState({ dialog: 'stl' });
  });
}

/** Cuts a 3D part with a plane. The outline becomes the component, as a drawing does. */
export function StlWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'stl');
  const { mesh, name } = useMesh();
  return (
    <Window
      open={open && !!mesh}
      className="top-[4vh] max-h-[92vh] overflow-auto !w-[min(44rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('stl.title')}</Dialog.Title>}
    >
      {mesh && <Cut key={name} mesh={mesh} name={name} />}
    </Window>
  );
}

function Cut({ mesh, name }: { mesh: Mesh; name: string }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const [size, setSize] = useState<Size>('mm');
  const [across, setAcross] = useState<Axis>(1);
  const [up, setUp] = useState<Axis>(2);
  const [share, setShare] = useState(0.5);
  const { low, high } = mesh;
  const at = low[across] + share * (high[across] - low[across]);
  const made = useMemo(() => cutStl(mesh, across, up, at, SIZES[size]), [mesh, across, up, at, size]);
  const length = (v: number) => factText(v, 'length', unit, i18n.language);
  const place = length(at * SIZES[size]);
  const others = ([0, 1, 2] as const).filter((a) => a !== across);
  return (
    <>
      <p className="mt-2 text-mute">{t('stl.intro')}</p>
      <p className="mt-2">
        <bdi className="font-medium">{name}</bdi>{' '}
        <span className="text-mute">
          {t('stl.triangles', { n: (mesh.corners.length / 9).toLocaleString(i18n.language) })}
        </span>
      </p>
      <div className="mt-2 max-w-96">
        <Choice
          id="stl-unit"
          label={t('stl.unit')}
          value={size}
          options={(Object.keys(SIZES) as Size[]).map((s) => [s, s])}
          onChange={(s) => setSize(s as Size)}
        />
        <Choice
          id="stl-across"
          label={t('stl.across')}
          value={String(across)}
          options={AXES.map((a, i) => [String(i), a])}
          onChange={(v) => {
            const next = Number(v) as Axis;
            setAcross(next);
            if (next === up) setUp(next === 2 ? 1 : 2);
          }}
        />
        <Choice
          id="stl-up"
          label={t('stl.up')}
          value={String(up)}
          options={others.map((a) => [String(a), AXES[a]])}
          onChange={(v) => setUp(Number(v) as Axis)}
        />
        <label className="flex flex-col gap-1 py-1">
          <span className="flex justify-between gap-2 text-mute">
            {t('stl.place')} <bdi className="num">{place}</bdi>
          </span>
          <input
            type="range"
            className="w-full accent-(--color-accent) pointer-coarse:h-11"
            min={0}
            max={1}
            step={0.005}
            value={share}
            aria-valuetext={place}
            onChange={(e) => setShare(Number(e.target.value))}
          />
        </label>
      </div>
      {made.ok ? <Outline loops={made.part.loops} length={length} /> : null}
      <p role="status" className={made.ok ? 'mt-2 text-mute' : 'mt-2 font-medium text-gap'}>
        {made.ok ? t('stl.model') : t(`stl.${made.reason}`)}
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
        <button
          className={`${plain} border-accent`}
          disabled={!made.ok}
          onClick={() => {
            if (made.ok && putPart(made.part)) {
              useUi.setState({ dialog: null });
              say(t('stl.used'));
            }
          }}
        >
          {t('stl.use')}
        </button>
      </div>
    </>
  );
}

function Outline({ loops, length }: { loops: [number, number, number][][]; length: (v: number) => string }) {
  const { t } = useTranslation();
  const all = loops.flat();
  const x = all.map((c) => c[0]);
  const wide = Math.max(...x) - Math.min(...x);
  const high = Math.max(...all.map((c) => c[1]));
  const edge = 0.04 * Math.max(wide, high);
  const text = t('stl.size', { count: loops.length, wide: length(wide), high: length(high) });
  return (
    <figure className="mt-2">
      <svg
        role="img"
        aria-label={text}
        className="h-56 w-full rounded bg-field"
        viewBox={`${Math.min(...x) - edge} ${-edge} ${wide + 2 * edge} ${high + 2 * edge}`}
      >
        <path
          d={loops.map((l) => `M${l.map(([a, b]) => `${a} ${b}`).join('L')}Z`).join('')}
          fillRule="evenodd"
          className="fill-panel stroke-ink"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <figcaption className="mt-1">{text}</figcaption>
    </figure>
  );
}
