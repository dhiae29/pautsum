import type { CHOICES, ChoiceField } from './fields.ts';
import type { PARTS, PartKind, WELDS, WeldKind } from './parts.ts';
import type { Corner } from './solids.ts';

/** The numbers of a table row as types: numbers stay numbers, words become their list of choices. */
type Shape<T, G extends string> = {
  -readonly [K in keyof T]: T[K] extends number
    ? number
    : `${G}.${K & string}` extends ChoiceField
      ? (typeof CHOICES)[`${G}.${K & string}`][number]
      : never;
};
export type Part =
  | { [K in PartKind]: { kind: K } & Shape<(typeof PARTS)[K], 'part'> }[PartKind]
  | { kind: 'profile'; loops: Corner[][] };
export type Weld = { [K in WeldKind]: { kind: K } & Shape<(typeof WELDS)[K], 'weld'> }[WeldKind];
