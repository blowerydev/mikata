/** Pages whose data has changed between the server's render and hydration show what the client renders. */
import { afterEach, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { Button, Stack } from '@mikata/ui';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-(slot|fragment)[^>]*>/g, '')
  .replace(/ (id|data-mkt-\w+)="[^"]*"/g, '');

const upTo = (length: number) => Array.from({ length }, (_, i) => i + 1);

const helpers = `
  function Wrapped(props) { return <section>{props.children}</section>; }
  function Toggle() { return show(() => n() % 2, () => <u onClick={hit}>{n()}</u>); }
  function Either() { return switchMatch(() => n() % 2 ? "a" : "b", { a: () => <u onClick={hit}>a</u>, b: () => <s onClick={hit}>b</s> }); }
  function Rows() { return each(() => upTo(n()), (x) => <u onClick={hit}>{x}</u>); }
`;

const u = '<u onClick={hit}>{n()}</u>';

/** Each depends on `n()`: 0, 1, 2 or 3. */
const contents: string[] = [
  '{each(() => upTo(n()), (x) => <u onClick={hit}>{x}</u>)}',
  '{each(() => upTo(n()), (x) => <u onClick={hit}>{x}</u>, () => <s>none</s>)}',
  '{each(() => upTo(n()), (x) => <>r<u onClick={hit}>{x}</u></>)}',
  '{each(() => upTo(n()), (x) => <>{x}</>)}',
  '{each(() => upTo(n()), (x) => n() % 2 ? <u>{x}</u> : <s>{x}</s>, { static: true })}',
  '{each(() => upTo(n()), (x) => each(() => upTo(n() - x), (y) => <u onClick={hit}>{x}{y}</u>))}',
  '{transitionGroup(() => upTo(n()), (x) => <u onClick={hit}>{x}</u>, {})}',
  `{show(() => n(), () => ${u})}`,
  `{show(() => n() % 2, () => ${u})}`,
  `{show(() => n() % 2, () => ${u}, () => <s onClick={hit}>off</s>)}`,
  `{show(() => n() % 2, () => <>on${u}</>)}`,
  `{show(() => n() % 2, () => <>on${u}</>, () => <s>off</s>)}`,
  '{show(() => n() % 2, () => <>on</>, () => <>off</>)}',
  '{show(() => n() % 2, () => <>on</>)}',
  `{show(() => n() % 2, () => ${u}, undefined, { keepAlive: true })}`,
  `{show(() => n() % 2, () => ${u}, () => <s>off</s>, { keepAlive: true })}`,
  `{show(() => n() % 2, () => show(() => n() === 3, () => ${u}))}`,
  `{transition(() => n() % 2, () => ${u}, {})}`,
  `{switchMatch(() => n() % 2 ? "a" : "b", { a: () => ${u}, b: () => <s onClick={hit}>b</s> })}`,
  `{switchMatch(n, { 1: () => <>x${u}</>, 2: () => <s>2</s>, 3: () => <>t</>, default: () => <p><i>i</i>{n()}</p> })}`,
  `{n() % 2 ? ${u} : <s onClick={hit}>{n()}</s>}`,
  `{n() % 2 ? ${u} : "x"}`,
  `{n() % 2 ? "x" : ${u}}`,
  `{n() % 2 ? ["a", ${u}] : "a"}`,
  `{n() % 2 ? [${u}, <u onClick={hit}>2</u>] : <u onClick={hit}>1</u>}`,
  `{n() % 2 ? <>${u}<s>s</s></> : <s>1</s>}`,
  '{upTo(n()).map((x) => <u onClick={hit}>{x}</u>)}',
  '{upTo(n()).map((x) => [x, <u onClick={hit}>{n()}</u>])}',
  `{n() % 2 ? each(() => upTo(n()), (x) => <u onClick={hit}>{x}</u>) : <s>b</s>}`,
  `{n() % 2 ? show(() => n() === 1, () => ${u}) : each(() => upTo(n()), (x) => <s>{x}</s>)}`,
  '{n() % 2 ? <u>in</u> : <u>out</u>}',
  '{n() % 2 ? <p>in <b>b</b></p> : <p>out <b>b</b></p>}',
  '{n() % 2 ? <p><i>{n()}</i> x</p> : <p><i>i</i> y {n()}</p>}',
  '{n() % 2 ? <p><i>{n()}</i></p> : <p>{n()}<b>b</b></p>}',
  '{show(() => n() % 2, () => <p><i>i</i> in</p>, () => <p>out</p>)}',
  '<Toggle />', '<Either />', '<Rows />', '<Toggle /><Either />', '<Rows /><Toggle />',
  '<Wrapped><Toggle /><u onClick={hit}>z</u></Wrapped>',
  '<Wrapped><i>i</i><Rows /><u onClick={hit}>z</u></Wrapped>',
  `<Wrapped>{show(() => n() % 2, () => ${u})}{each(() => upTo(n()), (x) => <u onClick={hit}>{x}</u>)}<u onClick={hit}>z</u></Wrapped>`,
  '<Wrapped>t<Either /><u onClick={hit}>z</u></Wrapped>',
  '<Suspense fallback={() => <s />}><Either /></Suspense>',
  '<ErrorBoundary fallback={() => <s />}><Rows /></ErrorBoundary>',
  '<ErrorBoundary fallback={() => <s />}><Toggle /><u onClick={hit}>z</u></ErrorBoundary>',
  '<Dynamic component={n() % 2 ? Toggle : Either} />',
  '<Dynamic component={n() % 2 ? Rows : null} />',
];

const places: [name: string, open: string, close: string][] = [
  ['on its own', '<div>', '</div>'],
  ['before elements', '<div>', '<u onClick={hit}>{n()}</u><s onClick={hit}>s</s></div>'],
  ['after an element', '<div><u onClick={hit}>{n()}</u>', '</div>'],
  ['between elements', '<div><s onClick={hit}>{n()}</s>', '<u onClick={hit}>u</u></div>'],
  ['between text', '<div>s ', ' e</div>'],
  ['between slots', '<div>{n()}', '{n()}<u onClick={hit}>u</u></div>'],
  ['at the root', '<>', '<u onClick={hit}>z</u></>'],
];

for (const [place, open, close] of places) {
  it.each(contents)(`${place}: %s`, async (content) => {
    for (const server of [0, 1, 2, 3]) {
      for (const first of [0, 1, 2, 3]) {
        const [n, setN] = signal(server);
        let hits = 0;
        const App = compileApp(open + content + close, { ...runtime, n, upTo, hit: () => { hits++; } }, helpers);
        const container = document.createElement('div');
        container.innerHTML = (await renderToString(App)).html;
        setN(first);
        const client = mountClient(App);
        mounted.push(client, { container, dispose: runtime.hydrate(App, container) });
        document.body.append(container);
        // Leave animations end in a later task.
        const settled = () => new Promise((resolve) => setTimeout(resolve));
        for (const count of [first, 1, 2, 3, 0, 3, 2]) {
          setN(count);
          flushSync();
          if (content.includes('transition')) await settled();
          const message = `${server} on the server, ${first} at first, now ${count}`;
          expect(visible(container), message).toBe(visible(client.container));
          hits = 0;
          const targets = [...container.querySelectorAll('u')];
          for (const target of targets) target.click();
          if (!/static: true|<u>in/.test(content)) expect(hits, message).toBe(targets.length);
        }
      }
    }
  });
}

it.each([
  ['a table', '<table><tbody><tr><td>h</td></tr>', '<tr><td>f</td></tr></tbody></table>', 'tr', '<td>{x}</td>'],
  ['the end of a table', '<table><tbody><tr><td>h</td></tr>', '</tbody></table>', 'tr', '<td>{x}</td>'],
  ['a select', '<select><option>h</option>', '<option>f</option></select>', 'option', '{x}'],
  ['SVG', '<svg><g />', '<path /></svg>', 'circle', '<title>{x}</title>'],
])('works in %s', async (_, open, close, tag, inner) => {
  const row = `<${tag}>${inner}</${tag}>`;
  for (const content of [
    `{each(() => upTo(n()), (x) => ${row})}`,
    `{each(() => upTo(n()), (x) => <>${row}${row}</>)}`,
    `{show(() => n() % 2, () => { const x = 1; return ${row}; })}`,
    `{show(() => n() % 2, () => { const x = 1; return <>${row}${row}</>; })}`,
    `{n() % 2 ? upTo(n()).map((x) => ${row}) : null}`,
    `{upTo(n()).map((x) => ${row})}`,
  ]) {
    for (const server of [0, 1, 2, 3]) {
      for (const first of [0, 1, 2, 3]) {
        const [n, setN] = signal(server);
        const App = compileApp(open + content + close, { ...runtime, n, upTo });
        const container = document.createElement('div');
        container.innerHTML = (await renderToString(App)).html;
        setN(first);
        const client = mountClient(App);
        mounted.push(client, { container, dispose: runtime.hydrate(App, container) });
        for (const count of [first, 1, 2, 0, 3]) {
          setN(count);
          flushSync();
          expect(visible(container), `${content}: ${server}, ${first}, ${count}`).toBe(visible(client.container));
        }
      }
    }
  }
});

it('works among components that attach themselves to their parent', async () => {
  for (const content of [
    '{show(() => n() % 2, () => <Button onClick={hit}>a{n()}</Button>)}',
    '{each(() => upTo(n()), (x) => <Button onClick={hit}>r{x}</Button>)}',
  ]) {
    for (const server of [0, 1, 2]) {
      for (const first of [0, 1, 2]) {
        const [n, setN] = signal(server);
        let hits = 0;
        const App = compileApp(`<main><Stack><Button onClick={hit}>x</Button>${content}<Button onClick={hit}>z</Button></Stack></main>`,
          { ...runtime, Stack, Button, n, upTo, hit: () => { hits++; } });
        const container = document.createElement('div');
        container.innerHTML = (await renderToString(App)).html;
        setN(first);
        const client = mountClient(App);
        mounted.push(client, { container, dispose: runtime.hydrate(App, container) });
        document.body.append(container);
        for (const count of [first, 1, 2, 0]) {
          setN(count);
          flushSync();
          const labels = (root: Element) => [...root.querySelectorAll('button')].map((b) => b.textContent);
          expect(labels(container), `${content}: ${server}, ${first}, ${count}`).toEqual(labels(client.container));
          hits = 0;
          container.querySelectorAll('button').forEach((b) => b.click());
          expect(hits).toBe(container.querySelectorAll('button').length);
        }
      }
    }
  }
});

it('keeps the server nodes of rows both sides have', async () => {
  for (const [server, first] of [[3, 2], [2, 3], [2, 2]]) {
    const [n, setN] = signal(server!);
    const App = compileApp('<div>{each(() => upTo(n()), (x) => <u>{x}</u>)}<b>b</b></div>', { ...runtime, n, upTo });
    const container = document.createElement('div');
    container.innerHTML = (await renderToString(App)).html;
    const rows = [...container.querySelectorAll('u')];
    const b = container.querySelector('b');
    setN(first!);
    mounted.push({ container, dispose: runtime.hydrate(App, container) });
    expect([...container.querySelectorAll('u')].slice(0, 2)).toEqual(rows.slice(0, 2));
    expect(container.querySelectorAll('u')[0]).toBe(rows[0]);
    expect(container.querySelector('b')).toBe(b);
  }
});

it.each([
  ['empty', '{v()}', undefined, undefined],
  ['emptied', '{v()}', 'a', undefined],
  ['text', '{v()}', 'a', 'a'],
  ['changed text', '{v()}', 'a', 'b'],
  ['an element', '{v() && <u>{v()}</u>}', 'a', 'a'],
  ['a component', '<C />', 'a', 'a'],
])('keeps what a ref adds around a slot: %s', async (_, content, server, first) => {
  for (const method of ['append', 'prepend'] as const) {
    for (const ref of ['ref={add}', '{...{ ref: add }}']) {
      const [v, setV] = signal<string | undefined>(server);
      let onServer = true;
      const add = (el: Element) => {
        if (!onServer) el[method](document.createElement('canvas'));
      };
      const App = compileApp(`<main><div ${ref}>${content}</div></main>`, { v, add }, 'function C() { return <u>{v()}</u>; }');
      const container = document.createElement('div');
      container.innerHTML = (await renderToString(App)).html;
      onServer = false;
      setV(first);
      mounted.push({ container, dispose: runtime.hydrate(App, container) });
      expect(container.querySelectorAll('canvas').length).toBe(1);
      expect(container.textContent).toBe(first ?? '');
      setV('c');
      flushSync();
      expect(container.querySelectorAll('canvas').length).toBe(1);
      expect(container.textContent).toBe('c');
    }
  }
});
