/** What a dynamic slot renders are children of its element, with nothing in between. */
import { afterEach, describe, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
});

const parents: [string, string][] = [
  ['div', 'p'], ['ul', 'li'], ['section', 'a'], ['picture', 'source'], ['video', 'source'],
  ['details', 'p'], ['fieldset', 'label'], ['select', 'option'], ['tbody', 'tr'],
];
const lists = {
  each: (row: string) => `{each(items, (x) => <${row} id={x} />)}`,
  map: (row: string) => `{items().map((x) => <${row} id={x} />)}`,
  array: (row: string) => `{[<${row} id="a" />, <${row} id="b" />, ...items().slice(2).map((x) => <${row} id={x} />)]}`,
};

const ids = (root: Element): string[] => [...root.children].map((child) => `${child.localName}#${child.id}`);

describe.each(parents)('<%s>', (parent, row) => {
  it.each(Object.entries(lists))('%s', async (_, list) => {
    for (const last of ['', `<${row} id="z" />`]) {
      const jsx = `<${parent}><${row} id="y" />${list(row)}${last}</${parent}>`;
      const [items, setItems] = signal(['a', 'b']);
      const App = compileApp(jsx, { ...runtime, items });
      const client = mountClient(App);
      const host = document.createElement(parent === 'tbody' ? 'table' : 'div');
      const { html } = await renderToString(App);
      host.innerHTML = html;
      const serverRow = host.querySelector('#a');
      const hydrated = { container: host, dispose: runtime.hydrate(App, host) };
      mounted.push(client, hydrated);
      expect(host.querySelector('#a')).toBe(serverRow);
      for (const rows of [['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'd', 'c']]) {
        setItems(rows);
        flushSync();
        const expected = ['y', ...rows, ...(last ? ['z'] : [])].map((id) => `${row}#${id}`);
        for (const { container } of [client, hydrated]) {
          const root = container.querySelector(parent)!;
          expect(ids(root)).toEqual(expected);
        }
      }
      expect(html).not.toContain('<mkt-slot');
    }
  });
});

it('matches child selectors before hydration too', async () => {
  const App = compileApp(
    '<ul>{each(() => [1, 2], (x) => <li>{x}</li>)}<li>3</li></ul>', { ...runtime },
  );
  const page = await mountHydrated(App);
  mounted.push(page);
  const server = document.createElement('div');
  server.innerHTML = page.serverHtml;
  for (const root of [server, page.container]) expect(root.querySelectorAll('ul > li').length).toBe(3);
});

it('moves nodes without resetting them if the browser can', async () => {
  const proto = Element.prototype as unknown as { moveBefore?: unknown };
  const moved: Node[] = [];
  proto.moveBefore = function (this: Element, node: Node, before: Node | null) {
    moved.push(node);
    this.insertBefore(node, before);
  };
  try {
    const App = compileApp('<form>{each(() => [1, 2], (x) => <input id={"i" + x} />)}<b>b</b></form>', { ...runtime });
    const container = document.createElement('div');
    container.innerHTML = (await renderToString(App)).html;
    document.body.appendChild(container);
    const input = container.querySelector('input')!;
    mounted.push({ container, dispose: runtime.hydrate(App, container) });
    expect(moved).toContain(input);
    expect(container.querySelector('form')!.firstElementChild).toBe(input);
    container.remove();
  } finally {
    delete proto.moveBefore;
  }
});
