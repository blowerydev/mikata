/**
 * Control flow with several roots inside a table. The HTML parser moves unknown
 * elements out of tables, so the server cannot send the `<mkt-slot>` around such
 * a branch as an element there.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Dynamic, each, ErrorBoundary, hydrate, show, Suspense, switchMatch, transition, transitionGroup,
} from '@mikata/runtime';
import { effect, flushSync, signal } from '@mikata/reactivity';
import { renderToString } from '@mikata/server';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
let hits = 0;
let [on, setOn] = signal(true);
let [items, setItems] = signal<number[]>([1, 2]);

beforeEach(() => {
  hits = 0;
  [on, setOn] = signal(true);
  [items, setItems] = signal<number[]>([1, 2]);
});

afterEach(() => {
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

const scope = {
  Dynamic, each, ErrorBoundary, show, Suspense, switchMatch, transition, transitionGroup, effect,
  on: () => on(), items: () => items(), hit: () => { hits++; },
};

/** The page without comments and the wrappers that have no layout. */
const visible = (container: Element) =>
  container.innerHTML.replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');

const CELLS = 'td, th, col, caption, thead, tfoot, tbody, tr';

/** Mount `jsx` on the client and through hydration, which has to keep the server's nodes. */
async function mountBoth(jsx: string, helpers = '') {
  const App = compileApp(jsx, scope, helpers);
  const { html } = await renderToString(App);
  const page = document.createElement('div');
  page.innerHTML = html;
  expect(page.querySelector('mkt-slot')).toBeNull();
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  mounted.push(client, hydrated);
  // Nothing was moved by the parser, and nothing was built a second time.
  expect(visible(page).replace(/ data-mkt-(slots|fallback)(="")?/g, '')).toBe(visible(client.container));
  const expectSame = (change: () => void, text: string) => {
    change();
    flushSync();
    expect(client.container.textContent).toBe(text);
    expect(visible(hydrated.container)).toBe(visible(client.container));
  };
  return { client, hydrated, expectSame };
}

const ROW = '<tr><td onClick={hit}>{x}</td></tr>';
const LIST = `each(() => items(), (x) => ${ROW})`;
const helpers = `
  function List() { return ${LIST}; }
  function Pair() { return <><tr><td onClick={hit}>1</td></tr><tr><td onClick={hit}>2</td></tr></>; }
  function Off() { return <tr><td>off</td></tr>; }
`;

const branches: [string, string][] = [
  ['show()', '{show(() => on(), () => <CONTENT />, () => <Off />)}'],
  ['show() in show()', '{show(() => true, () => show(() => on(), () => <CONTENT />, () => <Off />))}'],
  ['switchMatch()', '{switchMatch(() => on() ? "a" : "b", { a: () => <CONTENT />, b: () => <Off /> })}'],
  ['Dynamic', '<Dynamic component={on() ? CONTENT : Off} />'],
  ['transition()', '{transition(() => on(), () => <CONTENT />, () => <Off />)}'],
  ['show() in ErrorBoundary',
    '<ErrorBoundary fallback={() => <Off />}>{show(() => on(), () => <CONTENT />, () => <Off />)}</ErrorBoundary>'],
  ['ErrorBoundary in show()',
    '{show(() => on(), () => <ErrorBoundary fallback={() => <Off />}><CONTENT /></ErrorBoundary>, () => <Off />)}'],
  ['Suspense in show()',
    '{show(() => on(), () => <Suspense fallback={() => <Off />}><CONTENT /></Suspense>, () => <Off />)}'],
  ['a fragment', '{show(() => on(), () => <><CONTENT /></>, () => <Off />)}'],
];

const places: [string, string, string, string][] = [
  ['alone', '', '', ''],
  ['between rows', 'a', 'z', '<tr><td>a</td></tr>|<tr><td onClick={hit}>z</td></tr>'],
];

for (const [name, branch] of branches) {
  for (const [place, before, after, siblings] of places) {
    describe(`${name} ${place}`, () => {
      const [first = '', last = ''] = siblings.split('|');
      const page = (content: string) =>
        `<main><table><tbody>${first}${branch.replaceAll('CONTENT', content)}${last}</tbody></table><p onClick={hit}>p</p></main>`;

      it.each(['List', 'Pair'])('%s', async (content) => {
        const { hydrated: { container }, expectSame } = await mountBoth(page(content), helpers);
        const text = (rows: string) => `${before}${rows}${after}p`;
        expectSame(() => {}, text('12'));
        document.body.append(container);
        const targets = [...container.querySelectorAll('td, p')].slice(before ? 1 : 0) as HTMLElement[];
        for (const target of targets) target.click();
        expect(hits).toBe(targets.length);

        if (content === 'List') expectSame(() => setItems([2, 3, 1]), text('231'));
        expectSame(() => setOn(false), text('off'));
        if (content === 'List') expectSame(() => setItems([1, 2]), text('off'));
        expectSame(() => setOn(true), text('12'));
        expectSame(() => setOn(false), text('off'));
      });
    });
  }
}

describe('other places', () => {
  it.each([
    ['cells in a <tr>', '<table><tbody><tr>', '</tr></tbody></table>', '<td>{x}</td>'],
    ['sections of a <table>', '<table><caption>c</caption>', '</table>', '<tbody><tr><td>{x}</td></tr></tbody>'],
    ['rows of a <thead>', '<table><thead>', '</thead></table>', '<tr><th>{x}</th></tr>'],
    ['columns', '<table><colgroup>', '</colgroup></table>', '<col id={"c" + x} />'],
  ])('%s', async (_, open, close, row) => {
    const { client, expectSame } = await mountBoth(
      `${open}{show(() => on(), () => each(() => items(), (x) => ${row}))}${close}`,
    );
    const steps = [() => setItems([2, 1, 3]), () => setOn(false), () => setOn(true), () => setItems([])];
    for (const step of steps) {
      step();
      flushSync();
      expectSame(() => {}, client.container.textContent!);
    }
  });

  it.each(['each', 'transitionGroup'])('rows of %s() with two <tr> each', async (list) => {
    const { hydrated: { container }, expectSame } = await mountBoth(`<table><tbody>
      {${list}(() => items(), (x) => <><tr><td>{x}</td></tr><tr><td>{x * 10}</td></tr></>)}
    </tbody></table>`);
    expectSame(() => {}, '110220');
    const kept = [...container.querySelectorAll('td')];
    expectSame(() => setItems([2, 1, 3]), '220110330');
    expect([...container.querySelectorAll('td')].slice(0, 4)).toEqual([kept[2], kept[3], kept[0], kept[1]]);
    expectSame(() => setItems([3]), '330');
    expectSame(() => setItems([]), '');
  });

  it('a table in a table', async () => {
    const inner = `<table><tbody>{show(() => on(), () => ${LIST})}</tbody></table>`;
    const { expectSame } = await mountBoth(
      `<table><tbody>{show(() => true, () => each(() => [7, 8], (y) => <tr><td>{y}</td><td>${inner}</td></tr>))}</tbody></table>`,
    );
    expectSame(() => {}, '712812');
    expectSame(() => setOn(false), '78');
    expectSame(() => setItems([3]), '78');
    expectSame(() => setOn(true), '7383');
  });

  it('keeps the server\'s rows', async () => {
    const App = compileApp(`<table><tbody>{show(() => on(), () => ${LIST})}</tbody></table>`, scope);
    const { html } = await renderToString(App);
    const container = document.createElement('div');
    container.innerHTML = html;
    const before = [...container.querySelectorAll(CELLS)];
    mounted.push({ container, dispose: hydrate(App, container) });
    expect([...container.querySelectorAll(CELLS)]).toEqual(before);
    expect(container.innerHTML).not.toMatch(/data-mkt-|<!--\/?mkt-slot/);
  });
});

describe('ErrorBoundary in a table', () => {
  const fallbacks: [string, string][] = [
    ['one row', '<tr><td>failed</td></tr>'],
    ['two rows', '<><tr><td>fai</td></tr><tr><td>led</td></tr></>'],
  ];

  it.each(fallbacks)('whose children throw on the server: %s', async (_, fallback) => {
    const { expectSame } = await mountBoth(
      `<table><tbody><tr><td>a</td></tr><ErrorBoundary fallback={() => ${fallback}}><Failing /></ErrorBoundary><tr><td>z</td></tr></tbody></table>`,
      `function Failing() { if (on()) throw new Error('x'); return <List />; } ${helpers}`,
    );
    expectSame(() => {}, 'afailedz');
  });

  it.each(fallbacks)('whose children throw only in the browser: %s', async (_, fallback) => {
    let browser = false;
    const App = compileApp(
      `<table><tbody><tr><td>a</td></tr><ErrorBoundary fallback={() => ${fallback}}><List /><Failing /></ErrorBoundary><tr><td onClick={hit}>z</td></tr></tbody></table>`,
      { ...scope, inBrowser: () => browser },
      `function Failing() { if (inBrowser()) throw new Error('x'); return <Off />; } ${helpers}`,
    );
    const { html } = await renderToString(App);
    const container = document.createElement('div');
    container.innerHTML = html;
    expect(container.textContent).toBe('a12offz');
    browser = true;
    mounted.push({ container, dispose: hydrate(App, container) });
    expect(container.textContent).toBe('afailedz');
    document.body.append(container);
    [...container.querySelectorAll('td')].at(-1)!.click();
    expect(hits).toBe(1);
  });
});
