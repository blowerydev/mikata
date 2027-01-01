/**
 * Compiled code finds each `{expression}` by its position among its
 * siblings. Checks that server HTML keeps a node for slots that would
 * otherwise vanish: ones that rendered nothing, and text next to other text.
 */
import { expect, it } from 'vitest';
import { _insert, _template, each, hydrate, Suspense } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
import { createQuery } from '@mikata/store';
import { compileApp, mountClient, mountHydrated } from './compile-app';

const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');

it.each([
  ['text after text', '<p>Count: {n()}</p>'],
  ['text before text', '<p>{n()} items</p>'],
  ['several texts', '<p>{n()} of {n()} <b>x</b></p>'],
  ['neighbouring slots', '<p>{n()}{n()}<i>z</i></p>'],
  ['an empty string', '<p>{e()}<b>x</b></p>'],
  ['an empty string after text', '<p>Hi {e()}!</p>'],
  ['a missing element', '<div>{f() && <p>yes</p>}<b>x</b></div>'],
  ['a missing element between others', '<div><i>a</i>{f() ? <p>{n()}</p> : null}<b>x</b>{f() && <u>t</u>}</div>'],
  ['a constant that is off', '<div>{false && <i>s</i>}<b>{n()}</b></div>'],
  ['loading and error rows before a list', '<div><h3>T</h3>{f() && <p>L</p>}{e() && <p>{e()}</p>}<ul>{each(() => [1, 2], (x) => <li>{x}</li>)}</ul></div>'],
])('updates %s after hydration', async (_, jsx) => {
  const [n, setN] = signal(1);
  const [e, setE] = signal('');
  const [f, setF] = signal(false);
  const App = compileApp(jsx, { n, e, f, each });
  const client = mountClient(App);
  const server = await mountHydrated(App);
  expect(visible(server.container)).toBe(visible(client.container));

  for (const [number, text, flag] of [[2, 'E', true], [3, '', false], [4, 'F', true]] as const) {
    setN(number); setE(text); setF(flag);
    flushSync();
    expect(visible(server.container)).toBe(visible(client.container));
  }
  client.dispose();
  server.dispose();
});

it.each([
  ['next to text', '<p>Count: {value()}</p>'],
  ['before an element', '<p>{value()}<b>x</b></p>'],
  ['on its own', '<p>{value()}</p>'],
])('shows the client value when it differs from the server text %s', async (_, jsx) => {
  const [value, setValue] = signal(0);
  const App = compileApp(jsx, { value });
  const { html } = await renderToString(App);
  setValue(5);
  const container = document.createElement('div');
  container.innerHTML = html;
  const dispose = hydrate(App, container);
  expect(visible(container)).toContain('5');
  expect(visible(container)).not.toContain('0');
  setValue(6);
  flushSync();
  expect(visible(container)).toContain('6');
  expect(visible(container)).not.toContain('5');
  dispose();
});

it('builds fresh content when only the client fills an empty slot', async () => {
  let onServer = true;
  const App = compileApp('<div>{value() && <p>saved</p>}<b>x</b></div>', { value: () => !onServer });
  const { html } = await renderToString(App);
  onServer = false;
  const container = document.createElement('div');
  container.innerHTML = html;
  const dispose = hydrate(App, container);
  expect(visible(container)).toBe('<div><p>saved</p><b>x</b></div>');
  dispose();
});

/** What a slot holds, by the value of `v()`. Each starts filled on the server. */
const contents: [name: string, jsx: string][] = [
  ['text', '{v()}'],
  ['an element', '{v() && <u>{v()}</u>}'],
  ['an element or nothing', '{v() ? <u>{v()}</u> : null}'],
  ['an array', '{v() && ["t", <u>{v()}</u>, v()]}'],
  ['an array that empties', '{[v(), v()]}'],
  ['a fragment', '{v() && <>t<u>{v()}</u><s>s</s></>}'],
  ['a list', '{v() && each(() => [1, 2], (x) => <u>{x}{v()}</u>)}'],
];

const places: [name: string, open: string, close: string][] = [
  ['on its own', '<div>', '</div>'],
  ['before an element', '<div>', '<b onClick={hit}>{n()}</b></div>'],
  ['after an element', '<div><b onClick={hit}>{n()}</b>', '</div>'],
  ['between elements', '<div><i>i</i>', '<b onClick={hit}>{n()}</b></div>'],
  ['before text', '<div>', ' end</div>'],
  ['after text', '<div>start ', '</div>'],
  ['between text', '<div>start ', ' end</div>'],
  ['between slots', '<div>{n()}', '{n()}</div>'],
  ['before a slot like it', '<div><i>i</i>', '{n() && <>x<b onClick={hit}>{n()}</b></>}</div>'],
  ['in a fragment', '<div><i>i</i>{<><p>', '</p><b onClick={hit}>{n()}</b></>}</div>'],
];

for (const [place, open, close] of places) {
  it.each(contents)(`removes %s of the server that the client does not have, ${place}`, async (_, content) => {
    for (const nothing of [undefined, null, false, '']) {
      const [v, setV] = signal<unknown>('a');
      const [n, setN] = signal(1);
      let hits = 0;
      const App = compileApp(open + content + close, { v, n, each, hit: () => { hits++; } });
      const container = document.createElement('div');
      container.innerHTML = (await renderToString(App)).html;
      const button = container.querySelector('b');
      setV(nothing);
      const client = mountClient(App);
      const dispose = hydrate(App, container);
      expect(visible(container), `${nothing}`).toBe(visible(client.container));

      // The siblings are still the server's, and work.
      expect(container.querySelector('b')).toBe(button);
      document.body.append(container);
      button?.click();
      expect(hits).toBe(button ? 1 : 0);

      for (const [value, count] of [['b', 1], [nothing, 2], ['c', 2], ['d', 3], [nothing, 3], ['e', 4]]) {
        setV(value);
        setN(count as number);
        flushSync();
        expect(visible(container), `${nothing}, then ${value}`).toBe(visible(client.container));
      }
      client.dispose();
      dispose();
      container.remove();
    }
  });
}

it.each([
  ['a table', '<table><tbody><tr><td>1</td></tr>{v() && <tr><td>{v()}</td></tr>}<tr><td>2</td></tr></tbody></table>'],
  ['the end of a table', '<table><tbody><tr><td>1</td></tr>{v() && each(() => [1, 2], (x) => <tr><td>{x}{v()}</td></tr>)}</tbody></table>'],
  ['a table, with several rows', '<table><tbody>{v() && [1, 2].map((x) => <tr><td>{x}{v()}</td></tr>)}<tr><td>2</td></tr></tbody></table>'],
  ['a select', '<select><option>1</option>{v() && [1, 2].map((x) => <option>{x}{v()}</option>)}<option>2</option></select>'],
  ['an option', '<select><option>{v()}</option></select>'],
  ['SVG', '<svg><g />{v() && [1, 2].map(() => <circle id={v()} />)}<path /></svg>'],
  ['two empty slots', '<div>{v() && <u>1</u>}{v()}{v() && <u>3</u>}<b>b</b></div>'],
  ['nested slots', '<div>{v() && <u>1</u>}<p>{v()}<b>b</b></p>{v()}</div>'],
])('removes what only the server has in %s', async (_, jsx) => {
  const [v, setV] = signal<string | undefined>('a');
  const App = compileApp(jsx, { v, each });
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  setV(undefined);
  const client = mountClient(App);
  const dispose = hydrate(App, container);
  expect(visible(container)).toBe(visible(client.container));
  for (const value of ['b', undefined, 'c', 'd']) {
    setV(value);
    flushSync();
    expect(visible(container)).toBe(visible(client.container));
  }
  client.dispose();
  dispose();
});

it.each([
  ['nothing on both sides', undefined],
  ['nothing on the client', 'a'],
])('keeps static siblings before a slot without a marker: %s', async (_, first) => {
  const [v, setV] = signal<string | undefined>(first);
  const App = () => {
    const root = _template('<div><h1>T</h1><p>p</p></div>').cloneNode(true) as HTMLElement;
    _insert(root, () => v());
    return root;
  };
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  setV(undefined);
  const dispose = hydrate(App, container);
  expect(visible(container)).toBe('<div><h1>T</h1><p>p</p></div>');
  setV('b');
  flushSync();
  expect(visible(container)).toBe('<div><h1>T</h1><p>p</p>b</div>');
  dispose();
});

it.each([
  ['text on its own', '<b>{q.data()}</b>'],
  ['text after text', '<b>got {q.data()}</b>'],
  ['an element before another', '<p>{q.data() && <u>{q.data()}</u>}<i>i</i></p>'],
])('shows the data of a query without seeded data once, in Suspense: %s', async (_, inner) => {
  const App = compileApp(
    `<main><Suspense fallback={() => <p>wait</p>}><Data /></Suspense><i>z</i></main>`,
    { Suspense, createQuery },
    `function Data() {
       const q = createQuery({ key: () => 'k', fn: async () => 'data', suspend: true });
       return ${inner};
     }`,
  );
  const { html } = await renderToString(App);
  expect(html).toContain('data');
  const container = document.createElement('div');
  container.innerHTML = html;
  const dispose = hydrate(App, container);
  const client = mountClient(App);
  expect(visible(client.container)).toBe('<main><p>wait</p><i>z</i></main>');
  expect(visible(container)).toBe(visible(client.container));
  await new Promise((resolve) => setTimeout(resolve, 10));
  flushSync();
  expect(client.container.textContent).toContain('data');
  expect(visible(container)).toBe(visible(client.container));
  client.dispose();
  dispose();
});
