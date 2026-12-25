/**
 * Compiled code finds each `{expression}` by its position among its
 * siblings. Checks that server HTML keeps a node for slots that would
 * otherwise vanish: ones that rendered nothing, and text next to other text.
 */
import { expect, it } from 'vitest';
import { each, hydrate } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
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
