/**
 * A list that starts empty, or a keep-alive `show()` that starts off, renders
 * only its marker, which is then the root of the branch around it. What it adds
 * later goes in front of the marker, and has to be swapped, moved and removed
 * together with it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Dynamic, each, ErrorBoundary, hydrate, lazy, portal, show, Suspense, switchMatch, transition, transitionGroup,
} from '@mikata/runtime';
import { effect, flushSync, signal } from '@mikata/reactivity';
import { renderToStream, renderToString } from '@mikata/server';
import { createQuery } from '@mikata/store';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '')
  .replace(/<div style="display: ?none;?">.*?<\/div>/g, '')
  .replace(/<div style="display: ?contents;?">(.*?)<\/div>/g, '$1');

let mounted: Mounted[] = [];
let [on, setOn] = signal(true);
let [items, setItems] = signal<number[]>([]);
let [groups, setGroups] = signal([1, 2, 3]);

beforeEach(() => {
  [on, setOn] = signal(true);
  [items, setItems] = signal<number[]>([]);
  [groups, setGroups] = signal([1, 2, 3]);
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
  on: () => on(), items: () => items(), groups: () => groups(),
};

function mountBoth(jsx: string, helpers = ''): Promise<Element[]> {
  return mountBothWith({}, jsx, helpers);
}

async function mountBothWith(extra: Record<string, unknown>, jsx: string, helpers = ''): Promise<Element[]> {
  const App = compileApp(jsx, { ...scope, ...extra }, helpers);
  const both = [mountClient(App), await mountHydrated(App)];
  mounted.push(...both);
  return both.map(({ container }) => container);
}

function expectAfter(roots: Element[], change: () => void, expected: string): void {
  change();
  flushSync();
  const [client, hydrated] = roots.map(visible);
  expect({ client, hydrated }).toEqual({ client: expected, hydrated: expected });
}

const rows = (values: number[]) => values.map((x) => `<u>${x}</u>`).join('');

/** Show `items` as rows, or nothing when there are none. */
const growing: [string, string][] = [
  ['each()', 'each(() => items(), (x) => <u>{x}</u>)'],
  ['transitionGroup()', 'transitionGroup(() => items(), (x) => <u>{x}</u>)'],
  ['keep-alive show()',
    'show(() => items().length, () => <>{each(() => items(), (x) => <u>{x}</u>)}</>, { keepAlive: true })'],
  ['each() in show()', 'show(() => true, () => each(() => items(), (x) => <u>{x}</u>))'],
  ['each() in each()', 'each(() => items().length ? [0] : [], () => each(() => items(), (x) => <u>{x}</u>))'],
  ['each() in a row that starts empty', 'each(() => [0], () => each(() => items(), (x) => <u>{x}</u>))'],
  ['each() in a component', '<List />'],
];

const outer: [string, string][] = [
  ['show()', '{show(() => on(), () => <Inner />, () => <s>off</s>)}'],
  ['the fallback of show()', '{show(() => !on(), () => <s>off</s>, () => <Inner />)}'],
  ['switchMatch()', '{switchMatch(() => on() ? "on" : "off", { on: () => <Inner />, off: () => <s>off</s> })}'],
  ['Dynamic', '<Dynamic component={on() ? Inner : Off} />'],
  ['ErrorBoundary',
    '<ErrorBoundary fallback={(_, reset) => <s ref={() => { resets.push(reset); }}>off</s>}><Failing /></ErrorBoundary>'],
  ['transition()', '{transition(() => on(), () => <Inner />, () => <s>off</s>)}'],
  ['a dynamic child', '{pick()}'],
  ['the fallback of each()', '{each(() => on() ? [] : [1], () => <s>off</s>, () => <Inner />)}'],
  ['show() in show()', '{show(() => true, () => show(() => on(), () => <Inner />, () => <s>off</s>))}'],
];

const helpersFor = (jsx: string) => `
  const resets = [];
  function List() { return each(() => items(), (x) => <u>{x}</u>); }
  function Inner() { return ${jsx}; }
  function Off() { return <s>off</s>; }
  function Failing() {
    effect(() => { if (!on()) throw new Error('off'); });
    return <Inner />;
  }
  function pick() { return on() ? <Inner /> : <s>off</s>; }
  effect(() => { if (on()) for (const reset of resets.splice(0)) reset(); });
`;

const places: [string, (content: string) => string][] = [
  ['between siblings', (c) => `<main><h1>x</h1>${c}<h2>z</h2></main>`],
  ['last', (c) => `<main><h1>x</h1>${c}</main>`],
  ['alone', (c) => `<main>${c}</main>`],
];

for (const [name, jsx] of outer) {
  for (const [place, page] of places) {
    describe(`${name} ${place} around`, () => {
      it.each(growing)('%s', async (_, innerJsx) => {
        const roots = await mountBoth(page(jsx), helpersFor(innerJsx));
        const off = page('<s>off</s>');
        expectAfter(roots, () => {}, page(''));
        expectAfter(roots, () => setItems([1, 2]), page(rows([1, 2])));
        expectAfter(roots, () => setItems([3, 1]), page(rows([3, 1])));
        expectAfter(roots, () => setOn(false), off);
        expectAfter(roots, () => setItems([]), off);
        expectAfter(roots, () => setOn(true), page(''));
        expectAfter(roots, () => setItems([4]), page(rows([4])));
        expectAfter(roots, () => setItems([]), page(''));
        expectAfter(roots, () => setItems([5, 6]), page(rows([5, 6])));
        expectAfter(roots, () => setOn(false), off);
        expectAfter(roots, () => setOn(true), page(rows([5, 6])));
        expectAfter(roots, () => setOn(false), off);
      });
    });
  }
}

describe('rows whose list starts empty', () => {
  const lists = [
    'each(() => groups(), (g) => each(() => items(), (x) => <u>{g * 10 + x}</u>))',
    'each(() => groups(), (g, i) => <Group g={g} i={i()} />)',
    'transitionGroup(() => groups(), (g) => each(() => items(), (x) => <u>{g * 10 + x}</u>))',
    'each(() => groups(), (g) => transitionGroup(() => items(), (x) => <u>{g * 10 + x}</u>))',
    'each(() => groups(), (g) => each(() => [g], (h) => each(() => items(), (x) => <u>{h * 10 + x}</u>)))',
  ];
  const helpers = 'function Group(props) { return each(() => items(), (x) => <u>{props.g * 10 + x}</u>); }';

  it.each(lists)('are moved, added and removed: %s', async (jsx) => {
    const page = places[0]![1];
    const roots = await mountBoth(page(`{${jsx}}`), helpers);
    const list = (values: number[]) => page(rows(values.flatMap((g) => items().map((x) => g * 10 + x))));
    expectAfter(roots, () => {}, page(''));
    expectAfter(roots, () => setItems([1, 2]), page(rows([11, 12, 21, 22, 31, 32])));
    for (const next of [[3, 2, 1], [2, 1, 3], [4, 2, 1, 3], [2, 5, 3, 4], [2, 3, 4], [6, 7], [], [1, 2, 3], [3]]) {
      expectAfter(roots, () => setGroups(next), list(next));
    }
    expectAfter(roots, () => setItems([]), page(''));
    expectAfter(roots, () => setGroups([3, 1, 2]), page(''));
    expectAfter(roots, () => setItems([7]), page(rows([37, 17, 27])));
  });
});

describe('parents that cannot hold a <mkt-slot>', () => {
  it.each([
    ['tbody', '<table><tbody>', '</tbody></table>', 'tr', '<td>{x}</td>'],
    ['g', '<svg><g>', '</g></svg>', 'circle', ''],
    ['select', '<select>', '</select>', 'option', '{x}'],
  ])('%s keeps the rows as its own children', async (parent, open, close, tag, content) => {
    const roots = await mountBoth(
      `${open}{show(() => on(), () => each(() => items(), (x) => <${tag}>${content}</${tag}>))}${close}`,
    );
    const children = () => {
      flushSync();
      return roots.map((root) => root.querySelector(parent)!.children.length);
    };
    setItems([1, 2, 3]);
    expect(children()).toEqual([3, 3]);
    setOn(false);
    expect(children()).toEqual([0, 0]);
    setItems([]);
    setOn(true);
    expect(children()).toEqual([0, 0]);
    setItems([1, 2]);
    expect(children()).toEqual([2, 2]);
  });
});

it('a list that outlives the branch it is shown in keeps up while it is away', () => {
  const App = compileApp(
    '<Keep />', scope,
    `function Keep() {
      const list = show(() => true, () => each(() => items(), (x) => <u>{x}</u>));
      return <main>{show(() => on(), () => list, () => <s>off</s>)}<h2>z</h2></main>;
    }`,
  );
  const client = mountClient(App);
  mounted.push(client);
  const page = (c: string) => `<main>${c}<h2>z</h2></main>`;
  const expectAll = (change: () => void, expected: string) => expectAfter([client.container, client.container], change, expected);
  expectAll(() => setItems([1, 2]), page(rows([1, 2])));
  expectAll(() => setOn(false), page('<s>off</s>'));
  expectAll(() => setItems([2, 3]), page('<s>off</s>'));
  expectAll(() => setOn(true), page(rows([2, 3])));
  expectAll(() => { setOn(false); setItems([]); }, page('<s>off</s>'));
  expectAll(() => setItems([4]), page('<s>off</s>'));
  expectAll(() => setOn(true), page(rows([4])));
});

describe.each([['empty', []], ['with rows', [9]]] as [string, number[]][])('a list that starts %s', (_, start) => {
  const contents: [string, string][] = [
    ...growing,
    ['a fragment', '<>{each(() => items(), (x) => <u>{x}</u>)}<b>b</b></>'],
  ];
  beforeEach(() => { setItems(start); });

  it.each(contents)('is removed with its portal: %s', async (_, jsx) => {
    const target = document.createElement('div');
    const before = target.appendChild(document.createElement('hr'));
    const App = compileApp(
      `<main>{show(() => on(), () => <p>{portal(() => <Inner />, target)}</p>)}</main>`,
      { ...scope, portal, target }, helpersFor(jsx),
    );
    for (const mount of [mountClient, mountHydrated]) {
      setItems(start);
      setOn(true);
      flushSync();
      mounted.push(await mount(App));
      const after = target.appendChild(document.createElement('hr'));
      const tail = jsx.startsWith('<>') ? '<b>b</b>' : '';
      for (const next of [[1, 2], [3, 1], [], [4]]) {
        setItems(next);
        flushSync();
        expect(visible(target)).toBe(`<hr>${rows(next)}${tail}<hr>`);
      }
      setOn(false);
      flushSync();
      expect([...target.childNodes]).toEqual([before, after]);
      after.remove();
      mounted.pop()!.dispose();
    }
  });

  // Hydration needs a component that has loaded, which renders without a fallback.
  it.each(contents)('is removed with the fallback of lazy(): %s', async (_, jsx) => {
    let loads: { resolve: (module: unknown) => void; reject: (error: Error) => void }[] = [];
    let retry!: () => void;
    const App = compileApp('<main><h1>x</h1><Later /><h2>z</h2></main>', {
      ...scope, lazy,
      load: () => new Promise((resolve, reject) => { loads.push({ resolve, reject }); }),
      failed: (_: Error, again: () => void) => { retry = again; return compileApp(jsx, scope, helpersFor(jsx))(); },
    }, `${helpersFor(jsx)}
      const Later = lazy(load, { fallback: () => <Inner />, error: failed });`);
    const client = mountClient(App);
    mounted.push(client);
    const page = (c: string) => `<main><h1>x</h1>${c}<h2>z</h2></main>`;
    const tail = jsx.startsWith('<>') ? '<b>b</b>' : '';
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const expectRows = (values: number[]) => {
      setItems(values);
      flushSync();
      // The page also has the wrappers of lazy() and of a keep-alive show().
      const html = visible(client.container).replace(/<\/?div[^>]*>/g, '');
      expect(html).toBe(page(rows(values) + tail));
    };
    expectRows([1, 2]);
    loads[0]!.reject(new Error('offline'));
    await new Promise((r) => setTimeout(r));
    expectRows([1, 2]);
    expectRows([3]);
    retry();
    expectRows([3, 4]);
    loads[1]!.resolve({ default: () => document.createElement('s') });
    await new Promise((r) => setTimeout(r));
    expect(visible(client.container)).toBe(page('<s></s>'));
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it('takes rows that are still leaving along', async () => {
    const done: (() => void)[] = [];
    const roots = await mountBothWith({ onLeave: (_: Element, end: () => void) => { done.push(end); } }, `<main>
      {show(() => on(), () => transitionGroup(() => items(), (x) => <u>{x}</u>, () => <i>none</i>, { onLeave }))}
      {each(() => groups(), (g) => transitionGroup(() => items(), (x) => <b>{g * 10 + x}</b>, { onLeave }))}
      <h2>z</h2></main>`);
    const text = () => roots.map((root) => root.querySelector('main')!.textContent!.replace(/\s/g, ''));
    const expectText = (change: () => void, expected: string) => {
      change();
      flushSync();
      expect(text()).toEqual([expected, expected]);
    };
    const finish = async () => {
      for (const end of done.splice(0)) end();
      await new Promise((r) => setTimeout(r));
    };
    setGroups([1, 2]);
    setItems([1, 2, 3]);
    flushSync();
    await finish();
    expectText(() => {}, '123111213212223z');
    // Row 2 is on its way out in front of the others, and moves and goes with them.
    expectText(() => setItems([1, 3]), '213121113222123z');
    expectText(() => setGroups([2, 1]), '213222123121113z');
    expectText(() => setOn(false), '222123121113z');
    expectText(() => setGroups([1]), '121113z');
    await finish();
    expectText(() => {}, '1113z');
    expectText(() => setOn(true), '131113z');
    expectText(() => setItems([]), '13none1113z');
    expectText(() => setOn(false), '1113z');
    await finish();
    expectText(() => {}, 'z');
  });
});

describe('lists that fill when their query is ready', () => {
  const list = 'each(() => query.data() ?? [], (x) => <u onClick={hit}>{x}</u>)';
  const contents: [string, string][] = [
    ['Suspense', '<Suspense fallback={() => <p>wait</p>}><Load /></Suspense>'],
    ['Suspense around several children', '<Suspense fallback={() => <p>wait</p>}><Load /><i>i</i></Suspense>'],
    ['ErrorBoundary in Suspense',
      '<Suspense fallback={() => <p>wait</p>}><ErrorBoundary fallback={() => <p>e</p>}><Load /></ErrorBoundary></Suspense>'],
    ['show()', '{setup()}{show(() => true, () => LIST)}'],
    ['the list itself', '{setup()}{LIST}'],
    ['a function', '{setup()}{list()}'],
  ];
  // What follows a list has to be found, also if the list was empty at first.
  const pages: typeof places = places.map(([place, page]) =>
    [place, (c) => page(c).replace('<h2>z</h2>', '<h2 onClick={hit}>{"z"}</h2>')]);
  let hits = 0;

  function makeApp(content: string, page: (content: string) => string, name: string, ready: boolean) {
    let query!: { data: () => number[] | undefined };
    return compileApp(page(content.replace('LIST', list)), {
      ...scope, hit: () => { hits++; }, query: { data: () => query.data() },
      setup: () => {
        query = ready ? { data: () => [1, 2] } : createQuery({
          key: () => name, fn: () => new Promise<number[]>((r) => setTimeout(() => r([1, 2]), 5)),
          suspend: content.startsWith('<Suspense'),
        });
        return null;
      },
    }, `function Load() { setup(); return ${list}; } function list() { return ${list}; }`);
  }

  async function streamed(app: () => Node): Promise<string> {
    const html = await new Response(renderToStream(app)).text();
    const page = document.createElement('div');
    page.innerHTML = html;
    for (const template of [...page.querySelectorAll('template')]) {
      page.querySelector(`#${template.id.replace('_t_', '_s_')}`)!.replaceWith(template.content);
    }
    for (const node of [...page.querySelectorAll('template, script')]) node.remove();
    return page.innerHTML;
  }

  for (const [i, [place, page]] of pages.entries()) {
    it.each(contents)(`${place}, in %s`, async (name, content) => {
      const expected = places[i]![1](rows([1, 2]) + (name.includes('several') ? '<i>i</i>' : ''));
      const client = mountClient(makeApp(content, page, `${name} ${place} client`, false));
      mounted.push(client);
      await new Promise((r) => setTimeout(r, 20));
      flushSync();
      expect(visible(client.container)).toBe(expected);

      const documents = [
        (await renderToString(makeApp(content, page, `${name} ${place} string`, false))).html,
        await streamed(makeApp(content, page, `${name} ${place} stream`, false)),
      ];
      for (const html of documents) {
        const container = document.createElement('div');
        container.innerHTML = html;
        expect(visible(container)).toBe(expected);
        const before = [...container.querySelectorAll('u, i, h1, h2')];
        mounted.push({ container, dispose: hydrate(makeApp(content, page, name, true), container) });
        expect(visible(container)).toBe(expected);
        expect([...container.querySelectorAll('u, i, h1, h2')]).toEqual(before);
        hits = 0;
        document.body.append(container);
        const targets = container.querySelectorAll<HTMLElement>('u, h2');
        for (const target of targets) target.click();
        expect(hits).toBe(targets.length);
      }
    });
  }
});
