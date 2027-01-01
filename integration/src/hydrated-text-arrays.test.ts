/** Text in `{['A ', n()]}`: the browser parses the server's adjacent text as one node. */
import { afterEach, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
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

const parents: [name: string, open: string, close: string][] = [
  ['as the only child', '<div>', '</div>'],
  ['as the only child of a cell', '<table><tbody><tr><td>', '</td></tr></tbody></table>'],
  ['as the only child of SVG text', '<svg><text>', '</text></svg>'],
  ['as the only child of an option', '<select><option>', '</option></select>'],
  ['between elements', '<div><i>1</i>', '<i>2</i></div>'],
  ['between text', '<div>s ', ' e</div>'],
  ['before an element', '<div>', '<i>2</i></div>'],
  ['after an element', '<div><i>1</i>', '</div>'],
  ['before text', '<div>', ' e</div>'],
  ['after text', '<div>s ', '</div>'],
  ['between signals', '<div>{n()}', '{n()}</div>'],
  ['before an element with a signal', '<div>', '<i onClick={hit}>{n()}</i></div>'],
  ['before text and an element with a signal', '<div>s ', ' e <i onClick={hit}>{n()}</i></div>'],
  ['in a fragment', '<div>{<>', '</>}</div>'],
  ['in a component', '<Wrapped>', '</Wrapped>'],
  ['in a component with siblings', '<Wrapped>s ', ' <i>2</i></Wrapped>'],
];

const contents: [jsx: string, html: (n: number) => string][] = [
  ['{["A ", n()]}', (n) => `A ${n}`],
  ['{[n(), " B"]}', (n) => `${n} B`],
  ['{["A ", n(), " B"]}', (n) => `A ${n} B`],
  ['{[n(), n()]}', (n) => `${n}${n}`],
  ['{[1, n(), 2.5, 0]}', (n) => `1${n}2.50`],
  ['{[n()]}', (n) => `${n}`],
  ['{["A"]}', () => 'A'],
  ['{["", n()]}', (n) => `${n}`],
  ['{[n(), ""]}', (n) => `${n}`],
  ['{["", ""]}', () => ''],
  ['{[""]}', () => ''],
  ['{[n() % 2 ? "" : "x"]}', (n) => (n % 2 ? '' : 'x')],
  ['{[n() % 2 ? "" : "x", "y"]}', (n) => (n % 2 ? 'y' : 'xy')],
  ['{["y", n() % 2 ? "x" : ""]}', (n) => (n % 2 ? 'yx' : 'y')],
  ['{["", n() % 2 ? "" : "x", ""]}', (n) => (n % 2 ? '' : 'x')],
  ['{["a", null, false, n(), undefined, true]}', (n) => `a${n}`],
  ['{["a", ["b", n(), ["c", [n()]]], []]}', (n) => `ab${n}c${n}`],
  ['{["a", <b>{n()}</b>, "c", n()]}', (n) => `a<b>${n}</b>c${n}`],
  ['{[n(), "c", <b>b</b>]}', (n) => `${n}c<b>b</b>`],
  ['{["a", n() % 2 ? <b>b</b> : "t", n()]}', (n) => `a${n % 2 ? '<b>b</b>' : 't'}${n}`],
  ['{upTo(n())}', (n) => upTo(n).join('')],
  ['{upTo(4 - n())}', (n) => upTo(4 - n).join('')],
  ['{upTo(n() - 1)}', (n) => upTo(n - 1).join('')],
  ['{upTo(n()).map((i) => [i, <b>{i}</b>])}', (n) => upTo(n).map((i) => `${i}<b>${i}</b>`).join('')],
  ['{n() % 2 ? ["a", n()] : n()}', (n) => (n % 2 ? `a${n}` : `${n}`)],
  ['{n() % 2 ? n() : ["a", n()]}', (n) => (n % 2 ? `${n}` : `a${n}`)],
  ['{n() % 2 ? ["a", n()] : null}', (n) => (n % 2 ? `a${n}` : '')],
  ['{["same", "same", n(), "same"]}', (n) => `samesame${n}same`],
  ['{["<b>&amp;", n(), "\\n x "]}', (n) => `&lt;b&gt;&amp;amp;${n}\n x `],
  ['{["a", n()]}{[n(), "b"]}', (n) => `a${n}${n}b`],
];

function upTo(length: number): number[] {
  return Array.from({ length: Math.max(0, length) }, (_, i) => i);
}

const helpers = 'function Wrapped(props) { return <div>{props.children}</div>; }';

for (const [name, open, close] of parents) {
  // These cannot hold HTML elements.
  const textOnly = /option|SVG/.test(name);
  const allowed = contents.filter(([jsx]) => !textOnly || !jsx.includes('<b>'));
  it.each(allowed)(`${name}: %s`, async (jsx, html) => {
    const [n, setN] = signal(1);
    let hits = 0;
    const App = compileApp(`<main>${open}${jsx}${close}</main>`, { n, upTo, hit: () => { hits++; } }, helpers);
    const client = mountClient(App);
    const hydrated = await mountHydrated(App);
    mounted.push(client, hydrated);
    for (const count of [1, 2, 3, 1, 4, 2]) {
      setN(count);
      flushSync();
      expect(visible(client.container), `client, ${count}`).toContain(
        open.replace('{n()}', `${count}`).replace(/\{?<\/?>|<Wrapped>/g, '') + html(count),
      );
      expect(visible(hydrated.container), `hydrated, ${count}`).toBe(visible(client.container));
    }
    const last = hydrated.container.querySelector('i:last-child');
    if (close.includes('hit') && last) {
      document.body.append(hydrated.container);
      last.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(hits).toBe(1);
    }
  });
}

/** What an array can hold besides text. `<u>` counts its clicks. */
const button = '<u onClick={hit}>{n()}</u>';
const items: string[] = [
  '<Button />', '<Several />', '<Name />', '<Nothing />', '<Icon />',
  'each(() => upTo(n()), (i) => <u onClick={hit}>{i}</u>)',
  'each(() => upTo(n()), (i) => <>r<u onClick={hit}>{i}</u></>)',
  'each(() => upTo(n()), (i) => <>r{i}</>)',
  'each(() => upTo(n()), (i) => document.createTextNode(i + ","))',
  `show(() => n() % 2, () => ${button})`,
  `show(() => n() % 2 === 0, () => ${button})`,
  'show(() => n() % 2, () => <>on</>)',
  'show(() => n() % 2 === 0, () => <>on</>)',
  `show(() => n() % 2, () => <>on ${button}</>, () => <>off</>)`,
  `show(() => n() % 2, () => ${button}, undefined, { keepAlive: true })`,
  `switchMatch(() => n() % 2 ? "a" : "b", { a: () => <>x${button}</>, b: () => ${button} })`,
  `<ErrorBoundary fallback={() => <s />}>${button}</ErrorBoundary>`,
  '<ErrorBoundary fallback={() => <s />}>text</ErrorBoundary>',
  `<Suspense fallback={() => <s />}>${button}</Suspense>`,
];

it.each(items)('keeps text in an array apart from %s', async (item) => {
  for (const array of [
    `{[${item}]}`,
    `{["A ", ${item}]}`,
    `{[${item}, " B"]}`,
    `{["A ", ${item}, " B", ${item}, n()]}`,
    `{off ? null : ["A ", ${item}, "z"]}`,
    `{["x", "y"].map((k) => [k, ${item}])}`,
    `{["x", "y"].map((k) => { return [k, ${item}]; })}`,
  ]) {
    for (const [open, close] of [
      ['<div>', '</div>'],
      ['<div>s ', ' e <u onClick={hit}>{n()}</u></div>'],
      ['<div><i>1</i>', '<u onClick={hit}>2</u></div>'],
      ['<Wrapped>', '</Wrapped>'],
      ['<Wrapped>s ', ' <u onClick={hit}>{n()}</u></Wrapped>'],
    ]) {
      const [n, setN] = signal(1);
      let hits = 0;
      const App = compileApp(open + array + close,
        { ...runtime, n, upTo, off: false, hit: () => { hits++; } },
        `${helpers}
         function Button() { return ${button}; }
         function Several() { return <>p<Button /> q</>; }
         function Name() { return document.createTextNode('Ann'); }
         function Nothing() { return null; }
         function Icon() {
           const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
           svg.addEventListener('click', hit);
           return svg;
         }`);
      const client = mountClient(App);
      const hydrated = await mountHydrated(App);
      mounted.push(client, hydrated);
      document.body.append(hydrated.container);
      for (const count of [1, 2, 3, 1, 0, 1]) {
        setN(count);
        flushSync();
        const message = `${open}${array}${close}, ${count}`;
        expect(visible(hydrated.container), message).toBe(visible(client.container));
        hits = 0;
        const targets = hydrated.container.querySelectorAll('u, svg');
        for (const el of targets) el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(hits, message).toBe(targets.length);
      }
    }
  }
});

it.each([
  ['{""}', ''],
  ['{n() % 2 ? "" : "x"}', 'x'],
  ['<Empty />', ''],
  ['<Name />', 'Ann'],
  ['{<Name />}', 'Ann'],
  ['{each(() => ["x"], (x) => document.createTextNode(x))}', 'x'],
])('finds the nodes after %s next to text', async (jsx, text) => {
  for (const [open, before] of [['', ''], ['s ', 's '], ['{n()}', '2'], ['<i>1</i>', '1']]) {
    const [n, setN] = signal(1);
    let hits = 0;
    const App = compileApp(`<p>${open}${jsx} e <u onClick={hit}>{n()}</u></p>`,
      { n, each: runtime.each, hit: () => { hits++; } },
      `function Empty() { return <>{''}</>; }
       function Name() { return document.createTextNode('Ann'); }`);
    const client = mountClient(App);
    const hydrated = await mountHydrated(App);
    mounted.push(client, hydrated);
    expect(visible(hydrated.container)).toBe(visible(client.container));
    setN(2);
    flushSync();
    for (const { container } of [client, hydrated]) {
      expect(container.textContent, open).toBe(`${before}${text} e 2`);
      hits = 0;
      document.body.append(container);
      container.querySelector('u')!.click();
      expect(hits).toBe(1);
    }
  }
});

it.each([
  '{["A ", n()]}', '{[n(), " B"]}', '{[n(), n()]}', '{["a", n(), <b>b</b>]}', '{["a", n() > 5 ? "" : "z", <b>b</b>]}',
])('shows the text of the client in %s when the server had another', async (jsx) => {
  for (const [open, close] of [['<p>', '</p>'], ['<p>s ', ' e</p>'], ['<p><i>1</i>', '<i>{n()}</i></p>']]) {
    for (const [server, first] of [[1, 12], [12, 1], [1, 2]] as const) {
      const [n, setN] = signal<number>(server);
      const App = compileApp(open + jsx + close, { n });
      const container = document.createElement('div');
      container.innerHTML = (await renderToString(App)).html;
      setN(first);
      const client = mountClient(App);
      mounted.push(client, { container, dispose: runtime.hydrate(App, container) });
      for (const count of [first, 2, 13]) {
        setN(count);
        flushSync();
        expect(visible(container), `${open}, ${server} to ${first}`).toBe(visible(client.container));
      }
    }
  }
});

it('adopts the server text of a single value and of the first item', async () => {
  const [n, setN] = signal(1);
  for (const [jsx, before, after] of [['{n()}', '1', '2'], ['{[n()]}', '1', '2']]) {
    setN(1);
    const App = compileApp(`<p>${jsx}</p>`, { n });
    const container = document.createElement('div');
    container.innerHTML = (await renderToString(App)).html;
    const text = container.firstChild!.firstChild as Text;
    expect(text.data).toBe(before);
    mounted.push({ container, dispose: runtime.hydrate(App, container) });
    setN(2);
    flushSync();
    expect(container.firstChild!.firstChild).toBe(text);
    expect(text.data).toBe(after);
  }
});
