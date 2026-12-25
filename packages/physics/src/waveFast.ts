/**
 * The loops of the full-wave solver (wave.ts) as WebAssembly SIMD: the same formulas, four cells at a time. Numbers
 * are 32 bits all the way, as on the GPU; the plain loops of wave.ts round only when they store.
 *
 * The program is put together here for one size of grid, because the distance from a cell to its neighbours is then a
 * fixed number.
 */

/** What a cell has, one number each. `near` and `far`: the weights of the inner and the outer pair of a difference. */
export const FIELDS = [
  ...['vx', 'vz', 'sxx', 'szz', 'sxz'],
  ...['bx', 'bz', 'm', 'l', 'mz', 'lz', 'mu', 'near', 'far'],
  ...['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
] as const;
export type Field = (typeof FIELDS)[number];
/** The absorbing edge along x, one number for each column: at whole and at half places. */
const ACROSS = ['wa', 'wb', 'ha', 'hb'] as const;

type Loop = (k: number, end: number, ...factors: number[]) => void;
export interface FastWave {
  fields: Record<Field, Float32Array>;
  across: Record<(typeof ACROSS)[number], Float32Array>;
  /** One metal all round, so one coefficient for all cells from k up to end; end - k is a multiple of 4. */
  speeds: Loop;
  stresses: Loop;
  /** Any cells of one row. After k and end: the first column, and b and a of the edge along z, whole and half. */
  anySpeeds: Loop;
  anyStresses: Loop;
}

/** Added and taken away again: what is below 1e-32 becomes 0. The processor is very slow with numbers near 1e-38. */
const TINY = 1e-25;

type Code = number[];
const leb = (n: number): Code => (n < 128 ? [n] : [(n & 127) | 128, ...leb(Math.floor(n / 128))]);
const sized = (code: Code): Code => [...leb(code.length), ...code];
const list = (items: readonly Code[]): Code => [...leb(items.length), ...items.flat()];
const get = (local: number): Code => [0x20, local];
const set = (local: number): Code => [0x21, local];
const number = (v: number): Code => [0x43, ...new Uint8Array(new Float32Array([v]).buffer)];
const [I32, F32, V128] = [0x7f, 0x7d, 0x7b];

/** The instructions for four cells at a time, and for one. */
const FOUR = {
  type: V128,
  bytes: 16,
  ...{ load: [0xfd, 0x00], store: [0xfd, 0x0b], all: [0xfd, 0x13] },
  ...{ add: [0xfd, ...leb(0xe4)], sub: [0xfd, ...leb(0xe5)], mul: [0xfd, ...leb(0xe6)] },
};
const ONE = {
  type: F32,
  bytes: 4,
  ...{ load: [0x2a], store: [0x38], all: [] as Code },
  ...{ add: [0x92], sub: [0x93], mul: [0x94] },
};

/** null: this browser cannot do it. */
export function fastWave(nx: number, nz: number, dt: number, c1: number, c2: number): FastWave | null {
  const n = nx * nz;
  // Spare room before the first field: a difference in the first rows looks up to two rows and two columns back.
  const spare = 2 * nx + 2;
  const start = (f: Field) => 4 * (spare + n * FIELDS.indexOf(f));
  const startAcross = (a: (typeof ACROSS)[number]) =>
    4 * (spare + n * FIELDS.length + nx * ACROSS.indexOf(a));

  function program(lanes: typeof FOUR) {
    const op = (code: Code) => (a: Code, b: Code) => [...a, ...b, ...code];
    const [add, sub, mul] = [op(lanes.add), op(lanes.sub), op(lanes.mul)];
    const place = (f: Field, di = 0, dj = 0) => [2, ...leb(start(f) + 4 * (dj * nx + di))];
    const load = (f: Field, di = 0, dj = 0) => [...get(0), ...lanes.load, ...place(f, di, dj)];
    const column = (a: (typeof ACROSS)[number]) => [...get(2), ...lanes.load, 2, ...leb(startAcross(a))];

    /** A loop over cells. Arguments: address, end, whole numbers, factors. Then come the constants and free locals. */
    const loop = (whole: number, factors: number, body: (at: (i: number) => number) => Code) => {
      const args = 2 + whole + factors;
      const constants = [c1, c2, TINY, dt];
      const at = (i: number) => args + i;
      const begin = [
        ...Array.from({ length: factors }, (_, i) => [...get(2 + whole + i), ...lanes.all, ...set(at(i))]),
        ...constants.map((v, i) => [...number(v), ...lanes.all, ...set(at(factors + i))]),
      ].flat();
      const on = (local: number) => [...get(local), 0x41, lanes.bytes, 0x6a, ...set(local)];
      const next = [...(whole ? on(2) : []), ...on(0), ...get(0), ...get(1), 0x49, 0x0d, 0];
      const locals = [[factors + constants.length + 4, lanes.type]];
      return sized([...list(locals), ...begin, 0x03, 0x40, ...body(at), ...next, 0x0b, 0x0b]);
    };
    /** h f' half a cell on along x or z: the inner pair and the outer pair, each with its weight. */
    const slope = (near: Code, far: Code) => (f: Field, along: 'x' | 'z', from: number) => {
      const v = (s: number) => (along === 'x' ? load(f, from + s) : load(f, 0, from + s));
      return add(mul(near, sub(v(1), v(0))), mul(far, sub(v(2), v(-1))));
    };
    const store = (f: Field, tiny: Code, value: Code) => [
      ...get(0),
      ...sub(add(value, tiny), tiny),
      ...lanes.store,
      ...place(f),
    ];

    const speeds = loop(0, 2, (at) => {
      const [bx, bz, one, two, tiny] = [0, 1, 2, 3, 4].map((i) => get(at(i))) as [
        Code,
        Code,
        Code,
        Code,
        Code,
      ];
      const d = slope(one, two);
      return [
        ...store('vx', tiny, add(load('vx'), mul(bx, add(d('sxx', 'x', -1), d('sxz', 'z', -1))))),
        ...store('vz', tiny, add(load('vz'), mul(bz, add(d('sxz', 'x', 0), d('szz', 'z', 0))))),
      ];
    });
    const stresses = loop(0, 3, (at) => {
      const [m, l, mu, one, two, tiny] = [0, 1, 2, 3, 4, 5].map((i) => get(at(i))) as [
        ...[Code, Code, Code],
        ...[Code, Code, Code],
      ];
      const d = slope(one, two);
      const [ax, az] = [at(7), at(8)];
      return [
        ...[...d('vx', 'x', 0), ...set(ax)],
        ...[...d('vz', 'z', -1), ...set(az)],
        ...store('sxx', tiny, add(load('sxx'), add(mul(m, get(ax)), mul(l, get(az))))),
        ...store('szz', tiny, add(load('szz'), add(mul(l, get(ax)), mul(m, get(az))))),
        ...store('sxz', tiny, add(load('sxz'), mul(mu, add(d('vx', 'z', 0), d('vz', 'x', -1))))),
      ];
    });

    /** Every cell its own coefficients, weights and absorbing edge. */
    const any = (
      body: (
        d: (into: number, p: Field, b: Code, a: Code, slope: Code) => Code,
        at: (i: number) => number,
      ) => Code,
    ) =>
      loop(1, 4, (at) => {
        const tiny = get(at(6));
        // The memory of the edge first, then the difference with the memory added.
        return body(
          (into, p, b, a, value) => [
            ...[...value, ...set(into)],
            ...store(p, tiny, add(mul(b, load(p)), mul(a, get(into)))),
            ...[...add(get(into), load(p)), ...set(into)],
          ],
          at,
        );
      });
    const d = slope(load('near'), load('far'));
    const anySpeeds = any((edge, at) => {
      const [zwb, zwa, zhb, zha] = [0, 1, 2, 3].map((i) => get(at(i))) as [Code, Code, Code, Code];
      const [tiny, step] = [get(at(6)), get(at(7))];
      const [dx, dz, ex, ez] = [at(8), at(9), at(10), at(11)];
      const moved = (v: 'vx' | 'vz', b: 'bx' | 'bz', one: number, two: number) =>
        store(v, tiny, add(load(v), mul(mul(step, load(b)), add(get(one), get(two)))));
      return [
        ...edge(dx, 'p0', column('wb'), column('wa'), d('sxx', 'x', -1)),
        ...edge(dz, 'p1', zwb, zwa, d('sxz', 'z', -1)),
        ...edge(ex, 'p2', column('hb'), column('ha'), d('sxz', 'x', 0)),
        ...edge(ez, 'p3', zhb, zha, d('szz', 'z', 0)),
        ...moved('vx', 'bx', dx, dz),
        ...moved('vz', 'bz', ex, ez),
      ];
    });
    const anyStresses = any((edge, at) => {
      const [zwb, zwa, zhb, zha] = [0, 1, 2, 3].map((i) => get(at(i))) as [Code, Code, Code, Code];
      const [tiny, step] = [get(at(6)), get(at(7))];
      const [ax, az, bxz, bzx] = [at(8), at(9), at(10), at(11)];
      const pressed = (s: 'sxx' | 'szz', one: 'm' | 'lz', two: 'l' | 'mz') =>
        store(s, tiny, add(load(s), mul(step, add(mul(load(one), get(ax)), mul(load(two), get(az))))));
      return [
        ...edge(ax, 'p4', column('hb'), column('ha'), d('vx', 'x', 0)),
        ...edge(az, 'p5', zwb, zwa, d('vz', 'z', -1)),
        ...edge(bxz, 'p6', zhb, zha, d('vx', 'z', 0)),
        ...edge(bzx, 'p7', column('wb'), column('wa'), d('vz', 'x', -1)),
        ...pressed('sxx', 'm', 'l'),
        ...pressed('szz', 'lz', 'mz'),
        ...store('sxz', tiny, add(load('sxz'), mul(mul(step, load('mu')), add(get(bxz), get(bzx))))),
      ];
    });
    return [speeds, stresses, anySpeeds, anyStresses];
  }

  const name = (s: string) => sized([...s].map((c) => c.charCodeAt(0)));
  const section = (id: number, items: Code[]) => [id, ...sized(list(items))];
  const kind = (whole: number, factors: number) => [
    0x60,
    ...list([...Array<Code>(2 + whole).fill([I32]), ...Array<Code>(factors).fill([F32])]),
    0,
  ];
  const [four, one] = [program(FOUR), program(ONE).slice(2)];
  const pages = Math.ceil((4 * (spare + n * FIELDS.length + nx * ACROSS.length)) / 65536);
  const names = ['speeds', 'stresses', 'anySpeeds', 'anyStresses', 'oneSpeeds', 'oneStresses'];
  const bytes = new Uint8Array([
    ...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
    ...section(1, [kind(0, 2), kind(0, 3), kind(1, 4)]),
    ...section(3, [[0], [1], [2], [2], [2], [2]]),
    ...section(5, [[0, ...leb(pages)]]),
    ...section(7, [[...name('memory'), 2, 0], ...names.map((s, i) => [...name(s), 0, i])]),
    ...section(10, [...four, ...one]),
  ]);
  let made: Record<string, Loop> & { memory: WebAssembly.Memory };
  try {
    made = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports as unknown as typeof made;
  } catch {
    return null;
  }
  const { buffer } = made.memory;
  const uniform =
    (run: Loop): Loop =>
    (k, end, ...factors) =>
      run(4 * k, 4 * end, ...factors);
  const any =
    (four: Loop, one: Loop): Loop =>
    (k, end, column = 0, ...edge) => {
      const whole = end - ((end - k) % 4);
      if (whole > k) four(4 * k, 4 * whole, 4 * column, ...edge);
      if (end > whole) one(4 * whole, 4 * end, 4 * (column + whole - k), ...edge);
    };
  const call = (s: string) => made[s] as Loop;
  return {
    fields: Object.fromEntries(
      FIELDS.map((f) => [f, new Float32Array(buffer, start(f), n)]),
    ) as FastWave['fields'],
    across: Object.fromEntries(
      ACROSS.map((a) => [a, new Float32Array(buffer, startAcross(a), nx)]),
    ) as FastWave['across'],
    speeds: uniform(call('speeds')),
    stresses: uniform(call('stresses')),
    anySpeeds: any(call('anySpeeds'), call('oneSpeeds')),
    anyStresses: any(call('anyStresses'), call('oneStresses')),
  };
}
