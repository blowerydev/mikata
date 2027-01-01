/** `row.label` in an `each()` callback follows a row from a store, and stays cheap for a plain one. */
import { afterEach, describe, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { flushSync, reactive } from '@mikata/reactivity';
import { createStore } from '@mikata/store';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
});

interface Row { id: number; label: string; on: boolean; deep: { x: string } }
const rows = (): { rows: Row[] } => ({
  rows: [1, 2].map((id) => ({ id, label: `l${id}`, on: false, deep: { x: `x${id}` } })),
});

const sources: [string, () => { state: { rows: Row[] }; edit: (fn: (draft: { rows: Row[] }) => void) => void }][] = [
  ['createStore()', () => {
    const [state, setState] = createStore(rows());
    return { state: state as { rows: Row[] }, edit: setState as never };
  }],
  ['reactive()', () => {
    const state = reactive(rows());
    return { state, edit: (fn) => fn(state) };
  }],
];

const contents: [string, string, string, string][] = [
  ['the only child', '<i>{row.label}</i>', 'l1', 'new'],
  ['text with siblings', '<i>a{row.label}<b>{row.deep.x}</b></i>', 'al1x1', 'anewdeep'],
  ['a template string', '<i>{`<${row.label}>`}</i>', '<l1>', '<new>'],
  ['a ternary', '<i>{row.on ? "yes" : "no"}</i>', 'no', 'yes'],
  ['a ternary with JSX', '<i>{row.on ? <b>yes</b> : <u>no</u>}</i>', 'no', 'yes'],
  ['a component prop', '<Row label={row.label} />', 'l1', 'new'],
  ['component children', '<Box>{row.label}</Box>', 'l1', 'new'],
  ['component children with siblings', '<Box>a{row.label}<b>b</b></Box>', 'al1b', 'anewb'],
  ['a fragment', '<><b>b</b>{row.label}</>', 'bl1', 'bnew'],
  ['a textarea', '<textarea>a{row.label}</textarea>', 'al1', 'anew'],
];
const helpers = `
  function Row(props) { return <i>{props.label}</i>; }
  function Box(props) { return <i>{props.children}</i>; }
`;

describe.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', (_, mount) => {
  describe.each(sources)('%s', (_name, create) => {
    it.each(contents)('updates %s', async (_what, jsx, before, after) => {
      for (const options of ['', ', { key: (row) => row.id }']) {
        const { state, edit } = create();
        const page = await mount(compileApp(
          `<main>{each(() => state.rows, (row) => ${jsx}${options})}</main>`, { ...runtime, state }, helpers,
        ));
        mounted.push(page);
        const text = () => page.container.textContent;
        const second = before.replace('l1', 'l2').replace('x1', 'x2');
        const first = page.container.querySelector('main')!.firstChild;
        expect(text()).toBe(before + second);
        edit(({ rows: [row] }) => { row!.label = 'new'; row!.deep.x = 'deep'; row!.on = true; });
        flushSync();
        expect(text()).toBe(after + second);
        expect(page.container.querySelector('main')!.firstChild).toBe(first);
      }
    });

    it('updates attributes', async () => {
      const { state, edit } = create();
      const page = await mount(compileApp(
        '<main>{each(() => state.rows, (row) => <i title={row.label} class={{ on: row.on }} data-x={row.deep.x} style={{ width: row.label }} />)}</main>',
        { ...runtime, state },
      ));
      mounted.push(page);
      const [a, b] = page.container.querySelectorAll('i');
      edit(({ rows: [row] }) => { row!.label = '5px'; row!.deep.x = 'deep'; row!.on = true; });
      flushSync();
      expect([a!.title, a!.className, a!.dataset.x, a!.style.width]).toEqual(['5px', 'on', 'deep', '5px']);
      expect([b!.title, b!.className, b!.dataset.x]).toEqual(['l2', '', 'x2']);
    });

    it('updates the value that show() passes on', async () => {
      const { state, edit } = create();
      const page = await mount(compileApp(
        '<main>{show(() => state.rows[0], (row) => <i>{row.label}</i>)}</main>', { ...runtime, state },
      ));
      mounted.push(page);
      const element = page.container.querySelector('i');
      edit(({ rows: [row] }) => { row!.label = 'new'; });
      flushSync();
      expect(page.container.textContent).toBe('new');
      expect(page.container.querySelector('i')).toBe(element);
    });
  });
});

it('stops with its row', () => {
  const state = reactive(rows());
  const removed = state.rows[0]!;
  let reads = 0;
  const { container, dispose } = mountClient(compileApp(
    '<main>{each(() => state.rows, (row) => <i title={note(row).label} class={row.label}>{row.label}</i>)}</main>',
    { ...runtime, state, note: (row: Row) => { reads++; return row; } },
  ));
  const element = container.querySelector('i')!;
  state.rows.shift();
  flushSync();
  const before = reads;
  removed.label = 'late';
  flushSync();
  expect(reads).toBe(before);
  expect(element.textContent).toBe('l1');
  expect(element.className).toBe('l1');
  dispose();
});

it('reads a plain row once, without an effect', () => {
  let reads = 0;
  const row = { get label() { reads++; return 'plain'; } };
  const { container } = mountClient(compileApp('<main>{each(() => [row], (row) => <i>{row.label}</i>)}</main>', { ...runtime, row }));
  expect(container.textContent).toBe('plain');
  expect(reads).toBe(1);
});
