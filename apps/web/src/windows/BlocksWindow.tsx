import {
  BLOCK_KINDS,
  BLOCKS,
  CHOICES,
  parseBlock,
  type BlockKind,
  type CalibrationBlock,
  type Field,
} from '@ultrasim/core';
import { Dialog, Tabs } from 'radix-ui';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BlockDrawing } from './BlockDrawing.tsx';
import {
  blockOf,
  changeBlock,
  copyBlock,
  isOwn,
  openBlock,
  removeBlock,
  saveBlock,
  useBlocks,
} from '../blocks.ts';
import { Calibration } from './Calibration.tsx';
import { ConfirmDelete, Window, plain } from './Dialogs.tsx';
import { saveText } from '../files.ts';
import { Choice, TextField } from '../form.tsx';
import { Paper } from '../Paper.tsx';
import { usePrefs } from '../ui.ts';
import { ValueBox } from '../ValueBox.tsx';
import { valueText } from '../words.ts';
import { named } from '../i18n/index.ts';

type List = 'holes' | 'notches' | 'flatHoles';
/** The letter of each list on the drawing, and its columns. */
const MARKS = { holes: 'H', notches: 'N', flatHoles: 'F' } as const;
const COLUMNS: Record<List, [key: string, field: Field][]> = {
  holes: [
    ['diameter', 'flaw.diameter'],
    ['depth', 'flaw.height'],
    ['position', 'flaw.x'],
  ],
  flatHoles: [
    ['diameter', 'flaw.diameter'],
    ['depth', 'flaw.height'],
    ['position', 'flaw.x'],
  ],
  notches: [
    ['length', 'flaw.length'],
    ['depth', 'flaw.height'],
    ['angle', 'flaw.angle'],
    ['position', 'flaw.x'],
  ],
};
const LISTS = ['holes', 'notches', 'flatHoles'] as const;
const SIZES: [key: 'length' | 'width' | 'thickness', field: Field][] = [
  ['length', 'part.length'],
  ['width', 'part.length'],
  ['thickness', 'part.thickness'],
];
const mm = (v: number) => v / 1000;

/** Calibration blocks: sizes, workshop drawing, and an instrument to calibrate on them. */
export function BlocksWindow() {
  const { t } = useTranslation();
  const state = useBlocks();
  const block = blockOf(state);
  return (
    <Window
      open
      className="top-[3vh] max-h-[94vh] !w-[min(76rem,calc(100vw-2rem))] overflow-auto"
      title={<Dialog.Title className="text-lg font-semibold">{t('blocks.title')}</Dialog.Title>}
    >
      <Choice
        id="block-chosen"
        label={t('blocks.block')}
        wide
        value={block.id}
        options={[...BLOCKS, ...state.own].map((b) => [b.id, named(b.name)])}
        onChange={(chosen) => useBlocks.setState({ chosen })}
      />
      <Tabs.Root defaultValue="block" className="mt-2">
        <Tabs.List aria-label={t('blocks.title')} className="flex gap-2">
          {(['block', 'calibrate'] as const).map((tab) => (
            <Tabs.Trigger
              key={tab}
              value={tab}
              className={`${plain} aria-selected:border-accent aria-selected:bg-accent aria-selected:text-accent-ink`}
            >
              {t(`blocks.tab.${tab}`)}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="block" className="mt-3">
          <Designer key={block.id} block={block} own={isOwn(state)} />
        </Tabs.Content>
        <Tabs.Content value="calibrate" className="mt-3">
          <Calibration key={block.id} block={block} />
        </Tabs.Content>
      </Tabs.Root>
      <div className="mt-4 flex justify-end">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </Window>
  );
}

function Designer({ block, own }: { block: CalibrationBlock; own: boolean }) {
  const { t } = useTranslation();
  const drawing = useRef<SVGSVGElement>(null);
  const change = (c: object) => {
    const reason = changeBlock(c);
    return reason && t(`blocks.bad.${reason}`);
  };
  const read = parseBlock(block);
  const missing = read.ok ? read.missing.length : 0;
  const saveDrawing = () => {
    const svg = drawing.current?.cloneNode(true) as SVGSVGElement | undefined;
    if (!svg) return;
    svg.setAttribute('color', '#000');
    svg.removeAttribute('class');
    saveText(`${block.name}.svg`, new XMLSerializer().serializeToString(svg), 'image/svg+xml');
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[21rem_1fr]">
      <div>
        <div className="flex flex-wrap gap-2">
          <button
            className={plain}
            onClick={() => copyBlock(t('blocks.copyName', { name: named(block.name) }))}
          >
            {t('blocks.copy')}
          </button>
          <button className={plain} onClick={openBlock}>
            {t('blocks.open')}
          </button>
          {own && (
            <ConfirmDelete
              label={t('projects.deleteLabel', { name: block.name })}
              name={block.name}
              text={t('blocks.removeText')}
              onDelete={removeBlock}
            />
          )}
        </div>
        {own ? (
          <TextField
            id="block-name"
            label={t('blocks.name')}
            value={block.name}
            most={100}
            onChange={(name) => change({ name })}
          />
        ) : (
          <p className="mt-2 text-mute">{t(block.source ? 'blocks.fixedSource' : 'blocks.fixed')}</p>
        )}
        <fieldset disabled={!own} className="mt-1">
          <legend className="sr-only">{t('blocks.sizes')}</legend>
          <Choice
            id="block-kind"
            label={t('blocks.shape')}
            value={block.kind}
            options={BLOCK_KINDS.map((k) => [k, t(`blocks.kind.${k}`)])}
            onChange={(kind) => change(shapeOf(kind as BlockKind, block))}
          />
          {SIZES.map(([key, field]) => (
            <ValueBox
              key={key}
              label={t(`blocks.${key}`)}
              field={field}
              value={block[key]}
              canBeEmpty
              onChange={(v) => change({ [key]: v })}
            />
          ))}
          {block.kind !== 'flat' && (
            <ValueBox
              label={t('blocks.radius')}
              field="wedge.radius"
              value={block.radius}
              canBeEmpty
              onChange={(radius) => change({ radius })}
            />
          )}
          {LISTS.map((list) => (
            <Reflectors key={list} block={block} list={list} own={own} change={change} />
          ))}
        </fieldset>
      </div>
      <div className="min-w-0">
        {missing > 0 && (
          <p role="status" className="mb-2 font-medium text-serious">
            {t('blocks.missing', { count: missing })}
          </p>
        )}
        <BlockDrawing block={block} ref={drawing} />
        <p className="mt-2 text-mute">{t('blocks.drawingNote')}</p>
        {block.source && (
          <p className="mt-1 text-mute">
            {block.note && named(block.note)} {t('blocks.source', { source: block.source, date: block.date })}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={plain} onClick={() => print()}>
            {t('blocks.print')}
          </button>
          <button className={plain} onClick={saveDrawing}>
            {t('blocks.saveDrawing')}
          </button>
          <button className={plain} onClick={saveBlock}>
            {t('blocks.save')}
          </button>
        </div>
      </div>
      <Paper title={named(block.name)}>
        <BlockDrawing block={block} />
        <ReflectorTable block={block} />
        <p>{t('blocks.drawingNote')}</p>
      </Paper>
    </div>
  );
}

/** The same block in another shape. A radius is not guessed: the user types it. */
const shapeOf = (kind: BlockKind, block: CalibrationBlock) => ({
  kind,
  radius: kind === 'flat' || block.kind === 'flat' ? null : block.radius,
});

function Reflectors(props: {
  block: CalibrationBlock;
  list: List;
  own: boolean;
  change: (c: object) => string | null;
}) {
  const { t } = useTranslation();
  const { block, list, own, change } = props;
  const rows = block[list] as (Record<string, number | null> & { face?: string })[];
  if (!own && !rows.length) return null;
  const put = (i: number, c: object) =>
    change({ [list]: rows.map((r, j) => (j === i ? { ...r, ...c } : r)) });
  const deep = (block.thickness ?? mm(20)) / (list === 'notches' ? 10 : 2);
  const fresh =
    list === 'notches'
      ? { face: 'top', length: mm(10), depth: deep, angle: 90, position: 0 }
      : { diameter: mm(3), depth: deep, position: 0 };
  return (
    <section className="mt-3 border-t border-line pt-2">
      <h3 className="font-semibold">{t(`blocks.${list}`)}</h3>
      {rows.map((r, i) => (
        <fieldset key={i} className="mt-1 border-b border-line pb-1">
          <legend className="float-start me-2 pt-2 font-medium">{`${MARKS[list]}${i + 1}`}</legend>
          <div className="clear-both">
            {list === 'notches' && (
              <Choice
                id={`block-notch-${i}`}
                label={t('blocks.face')}
                value={r.face ?? 'top'}
                options={CHOICES['flaw.face'].map((f) => [f, t(`choice.flaw.face.${f}`)])}
                onChange={(face) => put(i, { face })}
              />
            )}
            {COLUMNS[list].map(([key, field]) => (
              <ValueBox
                key={key}
                label={t(`blocks.column.${key as 'depth'}`)}
                field={field}
                value={r[key] ?? null}
                canBeEmpty
                onChange={(v) => put(i, { [key]: v })}
              />
            ))}
            {own && (
              <button
                type="button"
                className={plain}
                aria-label={t('blocks.removeOne', { name: `${MARKS[list]}${i + 1}` })}
                onClick={() => change({ [list]: rows.toSpliced(i, 1) })}
              >
                {t('blocks.remove')}
              </button>
            )}
          </div>
        </fieldset>
      ))}
      {own && (
        <button
          type="button"
          className={`${plain} mt-2`}
          onClick={() => change({ [list]: [...rows, fresh] })}
        >
          {t(`blocks.add.${list}`)}
        </button>
      )}
    </section>
  );
}

/** For the workshop: every place counts from the left end. */
function ReflectorTable({ block }: { block: CalibrationBlock }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  return LISTS.filter((l) => block[l].length > 0).map((list) => (
    <section key={list}>
      <h2>{t(`blocks.${list}`)}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('blocks.mark')}</th>
            {list === 'notches' && (
              <th scope="col" className="!text-end">
                {t('blocks.face')}
              </th>
            )}
            {COLUMNS[list].map(([key]) => (
              <th key={key} scope="col" className="!text-end">
                {t(key === 'position' ? 'blocks.fromLeft' : `blocks.column.${key as 'depth'}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(block[list] as (Record<string, number | null> & { face?: 'top' | 'bottom' })[]).map((r, i) => (
            <tr key={i}>
              <th scope="row">{`${MARKS[list]}${i + 1}`}</th>
              {r.face && <td>{t(`choice.flaw.face.${r.face}`)}</td>}
              {COLUMNS[list].map(([key, field]) => {
                const v = r[key] ?? null;
                const shown =
                  key === 'position' && v !== null
                    ? block.length === null
                      ? null
                      : v + block.length / 2
                    : v;
                return (
                  <td key={key} dir="ltr">
                    {valueText(t, field, shown, unit)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  ));
}
