/** Components in `{[<A />, <B />]}` and in constant conditions, which are built outside of any signal. */
import { afterEach, expect, it } from 'vitest';
import { each, hydrate, show } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

const visible = (container: Element) =>
  container.innerHTML.replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');

/** `item(id)` counts its clicks by id and shows `n`. `selector` finds the parent of the items. */
const parents: [name: string, open: string, close: string, tag: string, content: string][] = [
  ['div', '<div>', '</div>', 'b', '{n()}'],
  ['p', '<section><p>', '</p><u>u</u></section>', 'b', '{n()}'],
  ['tbody', '<table><tbody>', '</tbody></table>', 'tr', '<td>{n()}</td>'],
  ['tr', '<table><tbody><tr>', '</tr></tbody></table>', 'td', '{n()}'],
  ['select', '<select>', '</select>', 'option', '{n()}'],
  ['svg', '<svg>', '</svg>', 'g', '<circle r={n()} />'],
  ['component', '<Wrapped>', '</Wrapped>', 'b', '{n()}'],
  ['fragment', '<div><>', '</></div>', 'b', '{n()}'],
];

const contents: [name: string, jsx: string, ids: string][] = [
  ['an array of components', '{[<A />, <B />]}', 'ab'],
  ['an array of elements', '{[ITEM(x), ITEM(y)]}', 'xy'],
  ['one component in an array', '{[<A />]}', 'a'],
  ['nested arrays', '{[<A />, [<B />, <A />]]}', 'aba'],
  ['a fragment in an array', '{[<A />, <><B />ITEM(x)</>]}', 'abx'],
  ['a list in an array', '{[<A />, <List />]}', 'axy'],
  ['a component with several roots', '{[<Pair />, <A />]}', 'aba'],
  ['an array with gaps', '{[<A />, null, off && <B />, <B />]}', 'ab'],
  ['a constant condition', '{off ? <A /> : <B />}', 'b'],
  ['a constant condition with an array', '{off ? null : [<A />, <B />]}', 'ab'],
  ['an array that is off', '{off && [<A />, <B />]}', ''],
  ['two arrays', '{[<A />, <B />]}{[<B />, <A />]}', 'abba'],
];

for (const [name, open, close, tag, content] of parents) {
  const item = (id: string, expr = `"${id}"`) =>
    `<${tag} id={${expr}} onClick={() => hit(${expr})}>${content}</${tag}>`;
  it.each(contents)(`${name}: hydrates %s`, async (_, jsx, ids) => {
    for (const [first, last] of [['', ''], ['1', '2'], ['1', ''], ['', '2']]) {
      let hits: string[] = [];
      const [n, setN] = signal(1);
      const App = compileApp(
        `${open}${first && item(first)}${jsx.replace(/ITEM\((\w)\)/g, (__, id) => item(id))}${last && item(last)}${close}`,
        { n, each, show, off: false, hit: (id: string) => { hits.push(id); } },
        `function A() { return ${item('a')}; }
         function B() { return ${item('b')}; }
         function Pair() { return <><A /><B /></>; }
         function List() { return each(() => ["x", "y"], (x) => ${item('', 'x')}); }
         function Wrapped(props) { return <div>{props.children}</div>; }`,
      );
      const client = mountClient(App);
      mounted.push(client);
      const hydrated = await mountHydrated(App);
      mounted.push(hydrated);
      for (const count of [1, 2, 3]) {
        setN(count);
        flushSync();
        expect(visible(hydrated.container)).toBe(visible(client.container));
        for (const { container } of [client, hydrated]) {
          hits = [];
          document.body.append(container);
          for (const el of container.querySelectorAll('[id]')) {
            el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          }
          container.remove();
          expect(hits.join('')).toBe(first + ids + last);
        }
      }
    }
  });
}

it('adopts the server nodes of an array', async () => {
  const App = compileApp('<div><i>1</i>{[<Off />, <Off />]}<i>2</i></div>', {},
    'function Off() { return <b>9</b>; }');
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  const nodes = [...container.querySelectorAll('b')];
  expect(nodes).toHaveLength(2);
  mounted.push({ container, dispose: hydrate(App, container) });
  expect([...container.querySelectorAll('b')]).toEqual(nodes);
  for (const [i, node] of nodes.entries()) expect(container.querySelectorAll('b')[i]).toBe(node);
});

it('still follows a getter from a constant condition', async () => {
  const [n, setN] = signal(1);
  const App = compileApp('<p>{off ? <b>x</b> : n}<i>z</i></p>', { n, off: false });
  for (const mount of [mountClient, mountHydrated]) {
    setN(1);
    const app = await mount(App);
    mounted.push(app);
    expect(visible(app.container)).toBe('<p>1<i>z</i></p>');
    setN(2);
    flushSync();
    expect(visible(app.container)).toBe('<p>2<i>z</i></p>');
  }
});

it('places nodes from props that are in an array', async () => {
  let hits = 0;
  const App = compileApp(
    '<main><Panel a={<b onClick={hit}>a</b>} c={<b onClick={hit}>c</b>} /></main>', { hit: () => { hits++; } },
    'function Panel(props) { const a = props.a; const c = props.c; return <p><i>1</i>{[a, c]}<i>2</i></p>; }',
  );
  for (const mount of [mountClient, mountHydrated]) {
    const app = await mount(App);
    mounted.push(app);
    expect(visible(app.container)).toBe('<main><p><i>1</i><b>a</b><b>c</b><i>2</i></p></main>');
    document.body.append(app.container);
    hits = 0;
    for (const b of app.container.querySelectorAll('b')) b.click();
    expect(hits).toBe(2);
  }
});

/** `[A]` in an expected text is a component that counts its clicks. */
it.each<[content: string, text: (n: number) => string]>([
  ['{[<A />, n()]}', (n) => `[A]${n}`],
  ['{[n(), <A />]}', (n) => `${n}[A]`],
  ['{[<A />, n(), <A />]}', (n) => `[A]${n}[A]`],
  ['{[<A />, "a", n(), "b", <A />, n()]}', (n) => `[A]a${n}b[A]${n}`],
  ['{[n(), n()]}', (n) => `${n}${n}`],
  ['{["a", n() > 1 ? n() : "", <A />]}', (n) => `a${n > 1 ? n : ''}[A]`],
  ['{[n() > 1 && <A />, n()]}', (n) => `${n > 1 ? '[A]' : ''}${n}`],
  ['{[n(), <Name />, <A />]}', (n) => `${n}Ann[A]`],
  ['{[<Name />, n(), <A />]}', (n) => `Ann${n}[A]`],
  ['{[<List />, n()]}', (n) => `[A][A]${n}`],
  ['{[n(), <List />, n()]}', (n) => `${n}[A][A]${n}`],
  ['{[<><A />c</>, n()]}', (n) => `[A]c${n}`],
  ['{names().map((name) => name + n())}', (n) => `x${n}y${n}`],
  ['{names().map((name) => [<A />, name, n()])}', (n) => `[A]x${n}[A]y${n}`],
])('updates text in %s', async (content, text) => {
  for (const [open, close, first, last] of [
    ['<p>', '</p>', '', ''],
    ['<p><i>1</i>', '<i>2</i></p>', '1', '2'],
    ['<p>s ', ' e</p>', 's ', ' e'],
    ['<p>', '<i>2</i></p>', '', '2'],
    ['<p><i>1</i>', '</p>', '1', ''],
    ['<table><tbody><tr><td>', '</td></tr></tbody></table>', '', ''],
    ['<svg><text>', '</text></svg>', '', ''],
    ['<svg><text>s ', ' e</text></svg>', 's ', ' e'],
    ['<Wrapped>', '</Wrapped>', '', ''],
  ]) {
    const [n, setN] = signal(1);
    let hits = 0;
    const App = compileApp(`<main>${open}${content}${close}</main>`,
      { n, each, names: () => ['x', 'y'], hit: () => { hits++; } },
      `function A() { return <a onClick={hit}>[A]</a>; }
       function Name() { return document.createTextNode('Ann'); }
       function List() { return each(() => [1, 2], () => <A />); }
       function Wrapped(props) { return <div>{props.children}</div>; }`);
    const client = mountClient(App);
    const hydrated = await mountHydrated(App);
    mounted.push(client, hydrated);
    document.body.append(hydrated.container);
    for (const count of [1, 2, 3, 1]) {
      setN(count);
      flushSync();
      const expected = first + text(count) + last;
      expect(client.container.textContent, open).toBe(expected);
      expect(hydrated.container.textContent, open).toBe(expected);
      hits = 0;
      const items = hydrated.container.querySelectorAll('a');
      for (const el of items) el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(hits, open).toBe(items.length);
    }
  }
});

it('shows the text of the client in an array when the server had another', async () => {
  const [n, setN] = signal(1);
  const App = compileApp('<p>{[<b>b</b>, n(), <i>i</i>]}</p>', { n });
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  setN(5);
  mounted.push({ container, dispose: hydrate(App, container) });
  expect(container.innerHTML).toBe('<p><b>b</b>5<i>i</i></p>');
  setN(6);
  flushSync();
  expect(container.innerHTML).toBe('<p><b>b</b>6<i>i</i></p>');
});
