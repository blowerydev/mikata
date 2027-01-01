/**
 * Control flow with several roots in parents that cannot hold a `<mkt-slot>`:
 * parts of tables, `<select>` and SVG. The server's HTML is parsed as a browser
 * does. `<select>` and SVG must not have the element in the page at all, since
 * its options do not count and its shapes are not drawn.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Dynamic, each, ErrorBoundary, portal, show, Suspense, switchMatch, transition, transitionGroup,
} from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
let hits: string[] = [];
let [on, setOn] = signal(true);
let [items, setItems] = signal<number[]>([1, 2]);

beforeEach(() => {
  hits = [];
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
  Dynamic, each, ErrorBoundary, portal, show, Suspense, switchMatch, transition, transitionGroup,
  on: () => on(), items: () => items(), hit: (id: unknown) => { hits.push(String(id)); },
};

const visible = (container: Element) =>
  container.innerHTML.replace(/<!--.*?-->|<\/?mkt-slot[^>]*>| data-mkt-[a-z]+(="[^"]*")?/g, '');

interface Parent {
  name: string;
  open: string;
  close: string;
  /** An item with an id and a click handler. */
  item: (id: string) => string;
  /** Finds the element that has the items as its children. */
  selector: string;
  /** Whether a `<mkt-slot>` in the page would hide the items. */
  unwraps: boolean;
}

const element = (tag: string, content = '') => (id: string) =>
  `<${tag} id={"i" + ${id}} onClick={() => hit(${id})}>${content.replace('ID', `{${id}}`)}</${tag}>`;

const parents: Parent[] = [
  { name: 'table', open: '<table>', close: '</table>', item: element('tbody', '<tr><td>ID</td></tr>'), selector: 'table', unwraps: false },
  { name: 'thead', open: '<table><thead>', close: '</thead></table>', item: element('tr', '<th>ID</th>'), selector: 'thead', unwraps: false },
  { name: 'tbody', open: '<table><tbody>', close: '</tbody></table>', item: element('tr', '<td>ID</td>'), selector: 'tbody', unwraps: false },
  { name: 'tr', open: '<table><tbody><tr>', close: '</tr></tbody></table>', item: element('td', 'ID'), selector: 'tr', unwraps: false },
  { name: 'colgroup', open: '<table><colgroup>', close: '</colgroup></table>', item: element('col'), selector: 'colgroup', unwraps: false },
  { name: 'select', open: '<select>', close: '</select>', item: element('option', 'ID'), selector: 'select', unwraps: true },
  { name: 'optgroup', open: '<select><optgroup label="g">', close: '</optgroup></select>', item: element('option', 'ID'), selector: 'optgroup', unwraps: true },
  { name: 'svg', open: '<svg>', close: '</svg>', item: element('circle'), selector: 'svg', unwraps: true },
  { name: 'g', open: '<svg><g>', close: '</g></svg>', item: element('g', '<circle r="1" />'), selector: 'svg > g', unwraps: true },
  { name: 'text', open: '<svg><text>', close: '</text></svg>', item: element('tspan', 'ID'), selector: 'text', unwraps: true },
  { name: 'a link in SVG', open: '<svg><a href="#x">', close: '</a></svg>', item: element('circle'), selector: 'a', unwraps: true },
];

/** `CONTENT` and `Off` are components. Off, the page shows item 9; on, what CONTENT does. */
const branches: [name: string, jsx: string][] = [
  ['show()', '{show(() => on(), () => <CONTENT />, () => <Off />)}'],
  ['show() in show()', '{show(() => true, () => show(() => on(), () => <CONTENT />, () => <Off />))}'],
  ['switchMatch()', '{switchMatch(() => on() ? "a" : "b", { a: () => <CONTENT />, b: () => <Off /> })}'],
  ['Dynamic', '<Dynamic component={on() ? CONTENT : Off} />'],
  ['transition()', '{transition(() => on(), () => <CONTENT />, () => <Off />)}'],
  ['ErrorBoundary', '<ErrorBoundary fallback={() => <Off />}>{show(() => on(), () => <CONTENT />, () => <Off />)}</ErrorBoundary>'],
  ['ErrorBoundary in show()',
    '{show(() => on(), () => <ErrorBoundary fallback={() => <Off />}><CONTENT /></ErrorBoundary>, () => <Off />)}'],
  ['a fallback of ErrorBoundary',
    '{show(() => on(), () => <ErrorBoundary fallback={() => <CONTENT />}><Fails /></ErrorBoundary>, () => <Off />)}'],
  ['Suspense', '<Suspense fallback={() => <Off />}>{show(() => on(), () => <CONTENT />, () => <Off />)}</Suspense>'],
  ['Suspense in show()',
    '{show(() => on(), () => <Suspense fallback={() => <Off />}><CONTENT /></Suspense>, () => <Off />)}'],
  ['a component', '<Wrapped>{show(() => on(), () => <CONTENT />, () => <Off />)}</Wrapped>'],
  ['a function', '{on() ? <CONTENT /> : <Off />}'],
];

const helpersFor = (item: Parent['item']) => `
  function List() { return each(() => items(), (x) => ${item('x')}); }
  function Pair() { return <>${item('1')}${item('2')}</>; }
  function Mixed() { return <>${item('5')}{each(() => items(), (x) => ${item('x')})}${item('6')}</>; }
  function Off() { return ${item('9')}; }
  function Fails() { throw new Error('x'); }
  function Wrapped(props) { return props.children; }
`;

/** The ids of the items, in the order they are in the page. */
const idsIn = (container: Element, selector: string) =>
  [...container.querySelector(selector)!.querySelectorAll('[id]')].map((el) => el.id.slice(1));

/** Mount on the client and through hydration, and check that both show `expected` after each change. */
async function mountBoth(parent: Parent, jsx: string, extraScope = {}, helpers = '') {
  const App = compileApp(jsx, { ...scope, ...extraScope }, helpersFor(parent.item) + helpers);
  const client = mountClient(App);
  mounted.push(client);
  const hydrated = await mountHydrated(App);
  mounted.push(hydrated);
  const page = document.createElement('div');
  page.innerHTML = hydrated.serverHtml;
  // The parser moved nothing, and what the page shows does not wait for hydration.
  expect(page.querySelector('mkt-slot')).toBeNull();
  expect(visible(page)).toBe(visible(client.container));
  const expectIds = (change: () => void, expected: string) => {
    change();
    flushSync();
    expect(visible(hydrated.container)).toBe(visible(client.container));
    for (const { container } of [client, hydrated]) {
      expect(idsIn(container, parent.selector).join('')).toBe(expected);
      if (parent.unwraps) expect(container.querySelector('mkt-slot')).toBeNull();
      document.body.append(container);
      const targets = [...container.querySelectorAll('[id]')];
      hits = [];
      for (const target of targets) target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(hits).toEqual(targets.map((target) => target.id.slice(1)));
      container.remove();
    }
  };
  return { client, hydrated, expectIds };
}

for (const parent of parents) {
  describe(parent.name, () => {
    for (const [place, first, last] of [['alone', '', ''], ['between items', '3', '4']]) {
      const page = (content: string) =>
        `${parent.open}${first && parent.item(first)}${content}${last && parent.item(last)}${parent.close}`;

      it.each(branches)(`%s, ${place}`, async (_, branch) => {
        for (const [content, shown] of [
          ['List', (ids: string) => ids], ['Pair', () => '12'], ['Mixed', (ids: string) => `5${ids}6`],
        ] as const) {
          setItems([1, 2]);
          setOn(true);
          const { expectIds } = await mountBoth(parent, page(branch.replaceAll('CONTENT', content)));
          const all = (ids: string) => first + ids + last;
          expectIds(() => {}, all(shown('12')));
          expectIds(() => setItems([2, 7, 1]), all(shown('271')));
          expectIds(() => setOn(false), all('9'));
          expectIds(() => setItems([7, 8]), all('9'));
          expectIds(() => setOn(true), all(shown('78')));
          expectIds(() => setItems([]), all(shown('')));
          expectIds(() => setItems([8]), all(shown('8')));
          expectIds(() => setOn(false), all('9'));
        }
      });

      it(`a list and components without a branch, ${place}`, async () => {
        const { expectIds } = await mountBoth(
          parent, page(`{each(() => items(), (x) => ${parent.item('x')})}<Pair />{on() ? [<Off />, <Off />] : null}`),
        );
        expectIds(() => {}, `${first}121299${last}`);
        expectIds(() => setItems([2, 7, 1]), `${first}2711299${last}`);
        expectIds(() => setItems([]), `${first}1299${last}`);
        expectIds(() => setItems([8]), `${first}81299${last}`);
        expectIds(() => setOn(false), `${first}812${last}`);
        expectIds(() => setOn(true), `${first}81299${last}`);
      });

      it.each(['each', 'transitionGroup'])(`rows of %s() with two items, ${place}`, async (list) => {
        const { hydrated, expectIds } = await mountBoth(
          parent,
          page(`{${list}(() => items(), (x) => <>${parent.item('x')}{show(() => on(), () => <Pair />, () => <Off />)}</>)}`),
        );
        expectIds(() => {}, `${first}112212${last}`);
        const kept = [...hydrated.container.querySelectorAll('[id]')].filter((el) => el.id === 'i2')[1];
        expectIds(() => setItems([7, 2]), `${first}712212${last}`);
        expect(hydrated.container.contains(kept!)).toBe(true);
        expectIds(() => setItems([2, 7]), `${first}212712${last}`);
        expectIds(() => setOn(false), `${first}2979${last}`);
        expectIds(() => setItems([7, 8, 2]), `${first}798929${last}`);
        expectIds(() => setOn(true), `${first}712812212${last}`);
        expectIds(() => setItems([8]), `${first}812${last}`);
        expectIds(() => setItems([]), first + last);
      });

      it(`a list that starts empty, ${place}`, async () => {
        setItems([]);
        const { expectIds } = await mountBoth(parent, page('{show(() => on(), () => <List />, () => <Off />)}'));
        expectIds(() => {}, first + last);
        expectIds(() => setItems([1, 2]), `${first}12${last}`);
        expectIds(() => setOn(false), `${first}9${last}`);
        expectIds(() => setOn(true), `${first}12${last}`);
      });

      it(`children that throw only in the browser, ${place}`, async () => {
        let browser = false;
        const App = compileApp(
          page('<ErrorBoundary fallback={() => show(() => on(), () => <Pair />, () => <Off />)}><List /><Late /></ErrorBoundary>'),
          { ...scope, inBrowser: () => browser },
          `${helpersFor(parent.item)} function Late() { if (inBrowser()) throw new Error('x'); return <Off />; }`,
        );
        const render = async () => {
          const { renderToString } = await import('@mikata/server');
          return (await renderToString(App)).html;
        };
        const { hydrate } = await import('@mikata/runtime');
        const container = document.createElement('div');
        container.innerHTML = await render();
        expect(idsIn(container, parent.selector).join('')).toBe(`${first}129${last}`);
        browser = true;
        mounted.push({ container, dispose: hydrate(App, container) });
        for (const [value, expected] of [[true, '12'], [false, '9'], [true, '12']] as const) {
          setOn(value);
          flushSync();
          expect(idsIn(container, parent.selector).join('')).toBe(first + expected + last);
          if (parent.unwraps) expect(container.querySelector('mkt-slot')).toBeNull();
          document.body.append(container);
          hits = [];
          for (const el of container.querySelectorAll('[id]')) {
            el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          }
          expect(hits.join('')).toBe(first + expected + last);
        }
      });
    }
  });
}

it.each([
  ['SVG', '<svg><text>', '</text></svg>', 'text'], ['an option', '<select><option>', '</option></select>', 'option'],
])('text next to text in %s', async (_, open, close, selector) => {
  const App = compileApp(`${open}Count: {items().length} of {items().length}${close}`, scope);
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  mounted.push(client, hydrated);
  for (const next of [[1, 2], [1], [1, 2, 3]]) {
    setItems(next);
    flushSync();
    for (const { container } of [client, hydrated]) {
      expect(container.textContent).toBe(`Count: ${next.length} of ${next.length}`);
      expect(container.querySelector(selector)!.children).toHaveLength(0);
    }
  }
});

it('a branch that is kept while it is out of the page', () => {
  const App = compileApp('<Keep />', scope, `function Keep() {
    const pair = show(() => true, () => <><circle id="i1" />{show(() => items().length > 2, () => <><circle id="i5" /><circle id="i6" /></>)}</>);
    return <svg>{show(() => on(), () => pair, () => <circle id="i9" />)}<circle id="i4" /></svg>;
  }`);
  const client = mountClient(App);
  mounted.push(client);
  const expectIds = (change: () => void, expected: string) => {
    change();
    flushSync();
    expect(idsIn(client.container, 'svg').join('')).toBe(expected);
    expect(client.container.querySelector('mkt-slot')).toBeNull();
  };
  expectIds(() => {}, '14');
  expectIds(() => setOn(false), '94');
  expectIds(() => setItems([1, 2, 3]), '94');
  expectIds(() => setOn(true), '1564');
  expectIds(() => setItems([1]), '14');
});

it('a portal into SVG', () => {
  const target = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const App = compileApp(
    '<p>{portal(() => show(() => on(), () => <><circle id="i1" /><circle id="i2" /></>, () => <circle id="i9" />), target)}</p>',
    { ...scope, target },
  );
  const client = mountClient(App);
  for (const [value, count] of [[true, 2], [false, 1], [true, 2]] as const) {
    setOn(value);
    flushSync();
    expect(target.children).toHaveLength(count);
  }
  client.dispose();
  expect(target.childNodes).toHaveLength(0);
});
