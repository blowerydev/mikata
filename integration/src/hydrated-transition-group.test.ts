/** `transitionGroup()` takes over the rows of the server, and then works as on the client. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Dynamic, each, ErrorBoundary, hydrate, show, switchMatch, transitionGroup } from '@mikata/runtime';
import { flushSync, onCleanup, signal } from '@mikata/reactivity';
import { renderToString } from '@mikata/server';
import { compileApp, mountClient, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
let [items, setItems] = signal<number[]>([]);
let [on, setOn] = signal(true);
let clicked: number[] = [];
let removed: number[] = [];

beforeEach(() => {
  [items, setItems] = signal<number[]>([]);
  [on, setOn] = signal(true);
  clicked = [];
  removed = [];
});

afterEach(() => {
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

function compile(jsx: string, options: Record<string, unknown> = {}): () => Node {
  return compileApp(jsx, {
    Dynamic, ErrorBoundary, show, switchMatch, transitionGroup, options,
    items: () => items(), on: () => on(),
    click: (x: number) => clicked.push(x),
    track: (x: number) => onCleanup(() => { removed.push(x); }),
  }, `
    function Row(props) { track(props.x); return <u onClick={() => click(props.x)}>{props.x}</u>; }
    function None() { return <p>none</p>; }
  `);
}

/** Hydrate `app`. `server` has the elements with content that were in the page before. */
async function mountHydrated(app: () => Node) {
  const { html } = await renderToString(app);
  const container = document.createElement('div');
  document.body.append(container);
  container.innerHTML = html;
  const server = [...container.querySelectorAll('u, b, p')];
  mounted.push({ container, dispose: hydrate(app, container) });
  return { container, html, server };
}

const elements = (container: Element) => [...container.querySelectorAll('u, b, p')];
const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');
const settle = () => new Promise((r) => setTimeout(r));

const row = (x: number) => `<u>${x}</u>`;
const pairRow = (x: number) => `<u>${x}</u><b>${x}</b>`;

const contents: [name: string, call: string, html: (values: number[]) => string][] = [
  ['rows', '(x) => <Row x={x} />, options', (v) => v.map(row).join('')],
  ['rows and a fallback', '(x) => <Row x={x} />, () => <None />, options',
    (v) => v.map(row).join('') || '<p>none</p>'],
  ['rows with several roots', '(x) => <><Row x={x} /><b>{x}</b></>, options', (v) => v.map(pairRow).join('')],
  ['a fallback with several roots', '(x) => <Row x={x} />, () => <><p>no</p><p>ne</p></>, options',
    (v) => v.map(row).join('') || '<p>no</p><p>ne</p>'],
  ['rows in a fragment', '(x) => <><Row x={x} /></>, options', (v) => v.map(row).join('')],
];

const places: [name: string, jsx: (list: string) => string, html: (rows: string) => string][] = [
  ['between siblings', (l) => `<main><h1>x</h1>{${l}}<h2>z</h2></main>`, (r) => `<main><h1>x</h1>${r}<h2>z</h2></main>`],
  ['first', (l) => `<main>{${l}}<h2>z</h2></main>`, (r) => `<main>${r}<h2>z</h2></main>`],
  ['last', (l) => `<main><h1>x</h1>{${l}}</main>`, (r) => `<main><h1>x</h1>${r}</main>`],
  ['alone', (l) => `<main>{${l}}</main>`, (r) => `<main>${r}</main>`],
  ['twice', (l) => `<main>{${l}}{${l}}<h2>z</h2></main>`, (r) => `<main>${r}${r}<h2>z</h2></main>`],
  ['next to a component and text', (l) => `<main>a <Row x={0} />{${l}} b <Row x={0} /></main>`,
    (r) => `<main>a <u>0</u>${r} b <u>0</u></main>`],
  ['in show()', (l) => `<main><h1>x</h1>{show(() => on(), () => <section>{${l}}</section>)}<h2>z</h2></main>`,
    (r) => `<main><h1>x</h1><section>${r}</section><h2>z</h2></main>`],
  ['as the root of a component', (l) => `<main><h1>x</h1><Dynamic component={() => ${l}} /><h2>z</h2></main>`,
    (r) => `<main><h1>x</h1>${r}<h2>z</h2></main>`],
];

for (const [place, jsx, html] of places) {
  describe(`transitionGroup() ${place}`, () => {
    describe.each(contents)('with %s', (_, call, rows) => {
      it.each([[[1, 2, 3]], [[1]], [[]]])('adopts %j', async (first) => {
        setItems(first);
        const app = compile(jsx(`transitionGroup(() => items(), ${call})`));
        const client = mountClient(app);
        mounted.push(client);
        const { container, server } = await mountHydrated(app);
        expect(elements(container)).toEqual(server);
        const nodes = elements(container);
        expect(nodes.every((node, i) => node === server[i])).toBe(true);
        for (const next of [first, [3, 1, 2], [4, 3, 2], [4, 5, 3, 2, 6], [], [7, 8], [8], []]) {
          setItems(next);
          flushSync();
          expect({ client: visible(client.container), hydrated: visible(container) })
            .toEqual({ client: html(rows(next)), hydrated: html(rows(next)) });
        }
      });
    });
  });
}

const page = (call: string) => `<main><h1>x</h1>{transitionGroup(() => items(), ${call})}<h2>z</h2></main>`;

it('wires, moves and disposes the adopted rows', async () => {
  setItems([1, 2, 3]);
  const { container, server } = await mountHydrated(compile(page('(x) => <Row x={x} />')));
  removed = [];
  (server[1] as HTMLElement).click();
  expect(clicked).toEqual([2]);
  setItems([3, 4, 1]);
  flushSync();
  const [three, , one] = elements(container);
  expect(three).toBe(server[2]);
  expect(one).toBe(server[0]);
  expect(removed).toEqual([2]);
});

it('each() as the last child adopts rows with several roots too', async () => {
  const app = compileApp('<main><h1>x</h1>{each(() => items(), (x) => <><u>{x}</u><b>{x}</b></>)}</main>', {
    each, items: () => items(),
  });
  setItems([1, 2]);
  const { container, server } = await mountHydrated(app);
  expect(elements(container).every((el, i) => el === server[i])).toBe(true);
  for (const next of [[1, 2], [2, 3, 1], [], [4]]) {
    setItems(next);
    flushSync();
    expect(visible(container)).toBe(`<main><h1>x</h1>${next.map(pairRow).join('')}</main>`);
  }
});

it('updates the index and keeps rows by key', async () => {
  const [people, setPeople] = signal([{ id: 1, name: 'a' }, { id: 2, name: 'b' }]);
  const app = compileApp(
    '<ul>{transitionGroup(() => people(), (p, i) => <u>{i()}{p.name}</u>, { key: (p) => p.id })}</ul>',
    { transitionGroup, people: () => people() },
  );
  const { container, server } = await mountHydrated(app);
  setPeople([{ id: 2, name: 'b' }, { id: 1, name: 'a' }]);
  flushSync();
  expect(elements(container).map((el) => el.textContent)).toEqual(['0b', '1a']);
  expect(elements(container)[0]).toBe(server[1]);
});

describe('animations', () => {
  const calls: string[] = [];
  const hooks = {
    onBeforeEnter: (el: Element) => calls.push(`before ${el.textContent}`),
    onEnter: (el: Element, done: () => void) => { calls.push(`enter ${el.textContent}`); done(); },
    onLeave: (el: Element, done: () => void) => { calls.push(`leave ${el.textContent}`); done(); },
  };
  const app = (options: Record<string, unknown> = {}) =>
    compile(page('(x) => <Row x={x} />, () => <None />, options'), { ...hooks, ...options });
  beforeEach(() => { calls.length = 0; });

  it.each([[[1, 2]], [[]]])('do not play for adopted content: %j', async (first) => {
    setItems(first);
    const { container, html } = await mountHydrated(app());
    await settle();
    expect(calls).toEqual([]);
    expect(html).not.toContain('class');
    expect(container.innerHTML).not.toContain('class');
  });

  it('play for rows that are added and removed later', async () => {
    setItems([1, 2]);
    const { container } = await mountHydrated(app());
    setItems([2, 3]);
    flushSync();
    expect(calls.sort()).toEqual(['before 3', 'enter 3', 'leave 1']);
    await settle();
    expect(elements(container).map((el) => el.textContent)).toEqual(['2', '3']);
  });

  it.each([[[1, 2], ['1', '2']], [[], ['none']]])('play for adopted content with appear: %j', async (first, texts) => {
    setItems(first as number[]);
    const { container, server } = await mountHydrated(app({ appear: true }));
    await settle();
    // Once each: in the browser, not on the server.
    expect(calls).toEqual((texts as string[]).flatMap((text) => [`before ${text}`, `enter ${text}`]));
    expect(elements(container).every((el, i) => el === server[i])).toBe(true);
  });

  it('with appear leave out a row that is gone again', async () => {
    setItems([1, 2]);
    const { html } = await renderToString(app({ appear: true }));
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.append(container);
    const dispose = hydrate(app({ appear: true }), container);
    dispose();
    container.remove();
    await settle();
    expect(calls).toEqual([]);
  });

  it('do not run on the server when the list changes there', async () => {
    const { html } = await renderToString(() => {
      const [list, setList] = signal([1, 2]);
      const root = compileApp(page('(x) => <u>{x}</u>, options').replaceAll('items()', 'list()'), {
        transitionGroup, list, options: { ...hooks, name: 'fade', appear: true },
      })();
      setList([2, 3]);
      flushSync();
      return root;
    });
    expect(calls).toEqual([]);
    expect(html.replace(/<!--.*?-->|<\/?mkt-slot[^>]*>| data-mkt-slots/g, '')).toBe('<main><h1>x</h1><u>2</u><u>3</u><h2>z</h2></main>');
  });
});
