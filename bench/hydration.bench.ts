/** Hydration of compiled pages, rows that read their item, and nested control flow. */
import { createRequire } from 'node:module';
import { bench, describe } from 'vitest';
import { JSDOM } from 'jsdom';
import * as reactivity from '@mikata/reactivity';
import { flushSync, reactive, signal } from '@mikata/reactivity';
import * as runtime from '@mikata/runtime';
import { hydrate, render } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { mikataJSXPlugin } from '../packages/compiler/src/transform';

const { window } = new JSDOM('<!doctype html><body></body>');
Object.assign(globalThis, {
  window, document: window.document, Node: window.Node,
  HTMLElement: window.HTMLElement, DocumentFragment: window.DocumentFragment,
});

interface Row { id: number; label: string; cls: string }
const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, id) => ({ id, label: `Row ${id}`, cls: `c${id % 3}` }));

const { transformSync } = createRequire(new URL('../packages/compiler/package.json', import.meta.url))('@babel/core');
const { code } = transformSync(`
  function Icon(props) { return <svg width="16"><path d={props.d} /></svg>; }
  function Button(props) { return <button type="button" class="btn">{props.icon}<span>{props.children}</span></button>; }
  function Card(props) {
    return <article class="card"><header>{props.header}</header><div>{props.children}</div></article>;
  }
  const Table = (rows) => () => <table><tbody>{each(rows, (row) =>
    <tr class={row.cls}><td>{row.id}</td><td title={row.label}>{row.label}</td><td><a>x</a></td></tr>)}</tbody></table>;
  const Cards = (rows) => () => <main>{each(rows, (row) =>
    <Card header={<h3>{row.label}</h3>}>
      <p>Text {row.label} more</p>
      <Button icon={<Icon d="M0 0" />}>Open</Button>
    </Card>)}</main>;
  const Toggles = (rows, on) => () => <ul>{each(rows, (row) =>
    <li>{row.label}{show(on, () => <b>yes</b>, () => <i>no</i>)}</li>)}</ul>;
  const Groups = (groups, rows) => () => <div>{each(groups, (group) =>
    <ul data-id={group.id}>{each(rows, (row) => <li>{row.label}</li>)}</ul>)}</div>;
`, { filename: 'bench.jsx', babelrc: false, configFile: false, parserOpts: { plugins: ['jsx'] }, plugins: [[mikataJSXPlugin, { labels: false }]] })!;
const scope = { ...reactivity, ...runtime };
const pages = new Function(
  ...Object.keys(scope),
  `${code!.replace(/^import\s+[^;]+;\s*$/gm, '')}\nreturn { Table, Cards, Toggles, Groups };`,
);
type Pages = Record<'Table' | 'Cards' | 'Toggles' | 'Groups', (...signals: (() => unknown)[]) => () => Node>;
/** Templates belong to the document that they are made in, so the server needs its own. */
const loadPages = (): Pages => pages(...Object.values(scope));
const { Table, Cards, Toggles, Groups } = loadPages();

async function hydration(name: keyof Pages, rows: () => Row[]): Promise<() => void> {
  const { html } = await renderToString(() => loadPages()[name](rows)(), { skipQueryCollection: true });
  const page = loadPages()[name](rows);
  return () => {
    const container = document.createElement('div');
    container.innerHTML = html;
    hydrate(page, container)();
  };
}
function mounting(page: () => Node): () => void {
  return () => render(page, document.createElement('div'))();
}

const thousand = makeRows(1000);
const fiveThousand = makeRows(5000);
const fromStore = reactive({ rows: makeRows(1000) });
const hydrateRows = await hydration('Table', () => thousand);
const hydrateManyRows = await hydration('Table', () => fiveThousand);
const hydrateCards = await hydration('Cards', () => makeRows(100));

const [on, setOn] = signal(false);
render(Toggles(() => thousand, on), document.createElement('div'));
const [groupRows, setGroupRows] = signal<Row[]>([]);
render(Groups(() => makeRows(100), groupRows), document.createElement('div'));
const order = makeRows(100);
const [groups, setGroups] = signal(order);
render(Groups(groups, () => makeRows(10)), document.createElement('div'));
flushSync();

describe('compiled pages', () => {
  bench('hydrate 1,000 table rows', hydrateRows);
  bench('hydrate 5,000 table rows', hydrateManyRows, { iterations: 5 });
  bench('hydrate 100 cards with JSX in props', hydrateCards);
  bench('create 1,000 plain rows', mounting(Table(() => thousand)));
  bench('create 1,000 rows from reactive()', mounting(Table(() => fromStore.rows)));
  bench('toggle show() in 1,000 rows', () => {
    setOn(!on());
    flushSync();
  });
  bench('fill and empty 100 nested lists', () => {
    setGroupRows(makeRows(10));
    flushSync();
    setGroupRows([]);
    flushSync();
  });
  bench('reverse 100 nested lists', () => {
    setGroups([...groups()].reverse());
    flushSync();
  });
});
