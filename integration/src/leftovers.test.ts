/** Small problems that the review of the hydration work left open. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { Stack } from '@mikata/ui';
import { flushSync, reactive, signal } from '@mikata/reactivity';
import { createStore } from '@mikata/store';
import { renderToString } from '@mikata/server';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
afterEach(() => { for (const { dispose } of mounted.splice(0)) dispose(); });

describe("generate: 'ssr' renders what the DOM build does", () => {
  const helpers = `
    function Inner() { return <u>c</u>; }
    function Card(props) { return <div {...props.rest}>{props.children}</div>; }`;
  it.each([
    '<ErrorBoundary fallback={() => <i>f</i>}><p>a</p></ErrorBoundary>',
    '<main><ErrorBoundary fallback={() => <i>f</i>}><p>{"<"}</p>{"<t>"}<p>b</p></ErrorBoundary></main>',
    '<main><Suspense fallback={<i>f</i>}><p>a</p><p>b</p></Suspense></main>',
    '<main>{each(() => [1, 2], (x) => <p>{x}</p>)}</main>',
    '<main>{each(() => [], (x) => <p>{x}</p>, () => <i>none</i>)}</main>',
    '<table><tbody>{each(() => [1], (x) => <><tr><td>{x}</td></tr><tr><td>2</td></tr></>)}</tbody></table>',
    '<main>{show(() => false, () => <p>a</p>, () => <b>n</b>, { keepAlive: true })}</main>',
    '<main>{switchMatch(() => 1, { 1: () => <p>a</p> })}</main>',
    '<main><Dynamic component={Inner} /></main>',
    '<main><Stack><p>a</p>{"t"}<p>b</p></Stack></main>',
    '<Card rest={{ id: "x" }}><p>a</p><Inner /></Card>',
  ])('%s', async (jsx) => {
    const scope = { ...runtime, Stack };
    const dom = await renderToString(compileApp(jsx, scope, helpers));
    const ssr = await renderToString(compileApp(jsx, scope, helpers, 'ssr'));
    // A fragment is one piece of HTML there, so a row with two has no marks.
    const visible = (html: string) => html.replace(/<!--\/?mkt-slot.*?-->|<\/?mkt-slot.*?>| data-mkt-\w+(="\d+")?/g, '');
    expect(visible(ssr.html)).toBe(visible(dom.html));
    const container = document.createElement('div');
    container.innerHTML = ssr.html;
    const expected = container.textContent;
    mounted.push({ container, dispose: runtime.hydrate(compileApp(jsx, scope, helpers), container) });
    expect(container.textContent).toBe(expected);
  });

  it.each([
    '<p class="a" id="z" {...{ class: "b", id: "q", title: "s" }}>x</p>',
    '<p {...{ className: "b", hidden: true }} class={String(1)}>x</p>',
    '<p style="color: red" {...{ style: { top: 0 } }}>x</p>',
    '<p style={{ color: "red" }} {...{ style: "top: 0" }}>x</p>',
    '<label for="a" {...{ htmlFor: "b" }}>x</label>',
    '<p title="a" {...{ title: null }} {...undefined}>x</p>',
    '<svg viewBox="0 0 1 1" {...{ strokeWidth: 2, "stroke-width": 3 }}><path d="M0 0" /></svg>',
  ])('with no attribute twice: %s', async (jsx) => {
    const parse = (html: string) => {
      const element = document.createElement('div');
      element.innerHTML = html;
      const { attributes } = element.firstElementChild!;
      // The space at the end of a style and the order do not matter.
      return Object.fromEntries([...attributes].map(({ name, value }) => [name, value.replace(/;$/, '')]));
    };
    const dom = (await renderToString(compileApp(jsx, runtime as never))).html;
    const ssr = (await renderToString(compileApp(jsx, runtime as never, '', 'ssr'))).html;
    expect(parse(ssr)).toEqual(parse(dom));
    const names = [...ssr.slice(0, ssr.indexOf('>')).matchAll(/ ([\w-]+)=/g)].map(([, name]) => name);
    expect(new Set(names).size).toBe(names.length);
  });
});

it('the server DOM stores class and style like a browser', async () => {
  const read = (): unknown[] => {
    const element = document.createElement('p');
    const before = [element.getAttribute('class'), element.hasAttribute('class')];
    element.setAttribute('class', '');
    const empty = [element.getAttribute('class'), element.hasAttribute('class'), element.className];
    element.setAttribute('STYLE', 'color: red');
    element.setAttribute('Class', 'a');
    const set = [element.getAttribute('class'), element.hasAttribute('style'), element.style.color];
    element.removeAttribute('CLASS');
    return [before, empty, set, element.hasAttribute('class'), element.className];
  };
  let onServer: unknown[] = [];
  const { html } = await renderToString(() => {
    onServer = read();
    const element = document.createElement('p');
    element.setAttribute('STYLE', 'color: red');
    return element;
  });
  expect(onServer).toEqual(read());
  expect(html).toMatch(/^<p style="color: red;?"><\/p>$/);
});

describe('a frozen object', () => {
  it('can be read in reactive()', () => {
    const inner = { list: [1], deep: { x: 1 } };
    const state = reactive({ frozen: Object.freeze({ inner, n: 1 }), open: inner });
    expect(state.frozen.inner.deep.x).toBe(1);
    // Wrapped where that is possible, also if it is in a frozen one too.
    expect(state.open).not.toBe(inner);
    expect(state.frozen.inner.list).toEqual([1]);
    expect(reactive(Object.freeze([{ a: 1 }]))[0]!.a).toBe(1);
  });

  it('can be read in createStore(), and replaced', () => {
    const [store, setStore] = createStore<{ user: { tags: { id: number } } }>({ user: Object.freeze({ tags: { id: 1 } }) });
    expect(store.user.tags.id).toBe(1);
    setStore((draft) => { draft.user = Object.freeze({ tags: { id: 2 } }); });
    expect(store.user.tags.id).toBe(2);
  });
});

describe.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', (_name, mount) => {
  it.each([
    ['a component', '<Row {...row} extra="x" />'],
    ['a component that passes the rest on', '<Outer {...row} extra="x" />'],
    ['an element', '<p title={row.label} {...{ id: row.id }}>{row.label}x</p>'],
  ])('a store item spread on %s stays up to date', async (_kind, jsx) => {
    const [store, setStore] = createStore({ rows: [{ id: 'a', label: 'one' }, { id: 'b', label: 'two' }] });
    const App = compileApp(`<main>{each(() => store.rows, (row) => ${jsx})}</main>`, { ...runtime, store }, `
      function Row(props) { return <p title={props.label}>{props.label}{props.extra}</p>; }
      function Outer(props) { const [own, rest] = splitProps(props, ['id']); return <Row {...rest} />; }`);
    const page = await mount(App);
    mounted.push(page);
    const first = page.container.querySelector('p');
    setStore((draft) => { draft.rows[0]!.label = 'new'; });
    flushSync();
    expect(page.container.textContent).toBe('newxtwox');
    expect(page.container.querySelector('p')).toBe(first);
    expect(first!.title).toBe('new');
  });
});

describe('a row that leaves a transitionGroup()', () => {
  function open(first: string[]) {
    const [items, setItems] = signal(first);
    const finish = new Map<string, () => void>();
    const moved: string[] = [];
    const container = document.createElement('div');
    document.body.append(container);
    const dispose = runtime.render(() => {
      const list = document.createElement('ul');
      list.append(runtime.transitionGroup(items, (item: string) => {
        const row = document.createElement('li');
        row.textContent = item;
        return row;
      }, { onLeave: (row: Element, done: () => void) => { finish.set(row.textContent!, done); } } as never));
      const insert = list.insertBefore;
      list.insertBefore = function <T extends Node>(node: T, before: Node | null): T {
        moved.push(node.textContent!);
        return insert.call(this, node, before) as T;
      };
      return list;
    }, container);
    mounted.push({ container, dispose: () => { dispose(); container.remove(); } });
    return {
      moved,
      text: () => container.textContent,
      set: (next: string[]) => { moved.length = 0; setItems(next); flushSync(); },
      end: async (item: string) => { finish.get(item)!(); await new Promise((resolve) => setTimeout(resolve)); },
    };
  }

  it.each([
    ['reversed', 'abcde', 'edba', 'edbca'],
    ['moved to the front', 'abcd', 'dab', 'dabc'],
    ['first', 'abcd', 'dcb', 'adcb'],
    ['with a new row', 'abc', 'cxa', 'cxab'],
  ])('stays behind the one it followed: %s', async (_case, from, to, during) => {
    const list = open([...from]);
    const gone = [...from].filter((item) => !to.includes(item));
    list.set([...to]);
    expect(list.text()).toBe(during);
    // Its animation would start again.
    for (const item of gone) expect(list.moved).not.toContain(item);
    for (const item of gone) await list.end(item);
    expect(list.text()).toBe(to);
  });

  it('moves nothing if the others keep their order', async () => {
    const list = open([...'abcd']);
    list.set([...'acd']);
    expect(list.text()).toBe('abcd');
    list.set([...'ad']);
    expect(list.text()).toBe('abcd');
    expect(list.moved).toEqual([]);
    await list.end('b');
    await list.end('c');
    expect(list.text()).toBe('ad');
  });
});
