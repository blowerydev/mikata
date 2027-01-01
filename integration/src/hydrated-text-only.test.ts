/**
 * `<title>`, `<textarea>`, `<style>` and `<script>` hold plain text: the HTML
 * parser reads a tag or comment in them as text, so nothing can mark a slot.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { each, show, switchMatch } from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
});

const helpers = `
  function Name() { return document.createTextNode('Ann'); }
  function Count() { return show(() => n() > 1, () => <>many</>, () => <>one</>); }
  function Two() { return <>{name} two</>; }
`;

const cases: [jsx: string, text: (n: number) => string][] = [
  ['Count: {n()} x', (n) => `Count: ${n} x`],
  ['Count: {n()}', (n) => `Count: ${n}`],
  ['{n()} x', (n) => `${n} x`],
  ['{n()}{n()}', (n) => `${n}${n}`],
  ['{n()}', (n) => `${n}`],
  ['Count: {n} x', (n) => `Count: ${n} x`],
  ['Hi {name}, {n()}', (n) => `Hi Ann, ${n}`],
  ['a {n() > 1 ? "many" : null} b', (n) => `a ${n > 1 ? 'many' : ''} b`],
  ['a {n() > 1 && ["x", "y"]} b', (n) => `a ${n > 1 ? 'xy' : ''} b`],
  ['a & {"<b>" + n()} c', (n) => `a & <b>${n} c`],
  ['a {show(() => n() > 1, () => <>on</>)} b', (n) => `a ${n > 1 ? 'on' : ''} b`],
  ['a {show(() => n() > 1, () => <>{name} on</>)} b', (n) => `a ${n > 1 ? 'Ann on' : ''} b`],
  ['a {switchMatch(() => n() > 1 ? "p" : "q", { p: () => <>P</>, q: () => <>Q</> })} b', (n) => `a ${n > 1 ? 'P' : 'Q'} b`],
  ['a {each(() => Array.from({ length: n() }, (_, i) => i), (i) => document.createTextNode(i + ","))} b',
    (n) => `a ${Array.from({ length: n }, (_, i) => `${i},`).join('')} b`],
  ['Hi <Name />, <Count /> <Two />', (n) => `Hi Ann, ${n > 1 ? 'many' : 'one'} Ann two`],
  ['Hi {[<Name />, <Name />]} {n()}', (n) => `Hi AnnAnn ${n}`],
  ['{show(() => n() > 1, () => <>on</>)}', (n) => (n > 1 ? 'on' : '')],
  ['<Two />', () => 'Ann two'],
  ['plain', () => 'plain'],
];

/** What the browser uses: text in child elements does not count. */
const ownText = (el: Element) =>
  [...el.childNodes].map((node) => (node.nodeType === 3 ? (node as Text).data : '')).join('');

for (const [tag, open, close] of [
  ['title', '<title>', '</title>'],
  ['textarea', '<div><b>1</b><textarea>', '</textarea><b onClick={hit}>2</b></div>'],
  ['style', '<style media="none">', '</style>'],
  ['script', '<script type="text/plain">', '</script>'],
  ['svg title', '<svg><title>', '</title><circle onClick={hit} /></svg>'],
] as const) {
  describe(tag, () => {
    it.each(cases)('%s', async (jsx, text) => {
      const [n, setN] = signal(1);
      let hits = 0;
      const App = compileApp(`${open}${jsx}${close}`,
        { n, each, show, switchMatch, name: 'Ann', hit: () => { hits++; } }, helpers);
      const client = mountClient(App);
      const hydrated = await mountHydrated(App);
      mounted.push(client, hydrated);

      const page = document.createElement('div');
      page.innerHTML = hydrated.serverHtml;
      const selector = tag.replace('svg ', '');
      expect(page.querySelector(selector)!.textContent, 'server').toBe(text(1));

      for (const count of [1, 2, 3, 1, 2]) {
        setN(count);
        flushSync();
        expect(ownText(client.container.querySelector(selector)!), 'client').toBe(text(count));
        expect(ownText(hydrated.container.querySelector(selector)!), 'hydrated').toBe(text(count));
      }
      const last = hydrated.container.querySelector('b:last-child, circle');
      if (last) {
        document.body.append(hydrated.container);
        last.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        hydrated.container.remove();
        expect(hits).toBe(1);
      }
    });
  });
}

it('keeps what was typed into a textarea before hydration', async () => {
  const { hydrate } = await import('@mikata/runtime');
  const { renderToString } = await import('@mikata/server');
  const [n, setN] = signal(1);
  const App = compileApp('<textarea>Count: {n()} x</textarea>', { n });
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  const textarea = container.querySelector('textarea')!;
  expect(textarea.value).toBe('Count: 1 x');
  textarea.value = 'typed';
  const dispose = hydrate(App, container);
  expect(container.querySelector('textarea')).toBe(textarea);
  expect(textarea.value).toBe('typed');
  setN(2);
  flushSync();
  expect(textarea.value).toBe('typed');
  expect(textarea.defaultValue).toBe('Count: 2 x');
  dispose();
});
