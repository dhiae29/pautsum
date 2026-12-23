import {
  BLOCKS,
  parseBlock,
  readBlock,
  writeBlock,
  type BlockReason,
  type CalibrationBlock,
} from '@ultrasim/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { pickFile, saveText } from './files.ts';
import i18n from './i18n/index.ts';
import { say } from './ui.ts';

interface Blocks {
  own: CalibrationBlock[];
  /** The id of the block on the screen. */
  chosen: string;
}
const first = (BLOCKS[0] as CalibrationBlock).id;

/** Calibration blocks of this device. They are not part of a project. */
export const useBlocks = create<Blocks>()(
  persist((): Blocks => ({ own: [], chosen: first }), {
    name: 'ultrasim-blocks',
    merge: (saved) => {
      const s = (saved ?? {}) as Partial<Blocks>;
      const own = (Array.isArray(s.own) ? s.own : []).flatMap((x) => {
        const read = parseBlock(x);
        return read.ok ? [read.block] : [];
      });
      return { own, chosen: typeof s.chosen === 'string' ? s.chosen : first };
    },
  }),
);

export const blockOf = ({ own, chosen }: Blocks): CalibrationBlock =>
  [...own, ...BLOCKS].find((b) => b.id === chosen) ?? (BLOCKS[0] as CalibrationBlock);
export const isOwn = ({ own, chosen }: Blocks) => own.some((b) => b.id === chosen);

const add = (block: CalibrationBlock) => {
  const id = `own:block:${crypto.randomUUID()}`;
  useBlocks.setState(({ own }) => ({ own: [...own, { ...block, id }], chosen: id }));
};

/** A copy of the block on the screen, to change. Its sizes are then the user's, so the source goes. */
export const copyBlock = (name: string) =>
  add({ ...blockOf(useBlocks.getState()), name, source: null, date: null, note: null });

/** Changes the block on the screen. An impossible block is refused, and this is why. */
export function changeBlock(change: object): BlockReason | null {
  const read = parseBlock({ ...blockOf(useBlocks.getState()), ...change });
  if (!read.ok) return read.reason;
  const { block } = read;
  useBlocks.setState(({ own }) => ({ own: own.map((b) => (b.id === block.id ? block : b)) }));
  return null;
}

export const removeBlock = () =>
  useBlocks.setState(({ own, chosen }) => ({ own: own.filter((b) => b.id !== chosen), chosen: first }));

export function saveBlock() {
  const block = blockOf(useBlocks.getState());
  saveText(`${block.name}.block.json`, writeBlock(block), 'application/json');
}

export function openBlock() {
  pickFile('.json,application/json', async (file) => {
    const read = readBlock(await file.text());
    if (!read.ok) return say(i18n.t(`blocks.bad.${read.reason}`), true);
    add(read.block);
    say(i18n.t('message.opened', { name: read.block.name }));
  });
}
