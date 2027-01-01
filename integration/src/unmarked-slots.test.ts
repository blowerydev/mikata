/**
 * The HTML of `renderToStaticString()` does not mark which nodes belong to which slot.
 * Hydrating it builds some again, but must end like a client render, with nothing left over.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { renderToString } from '@mikata/server';
import { compileApp } from './compile-app';

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

const helpers = `
  const Two = () => <><i class="first" title={n()} onClick={hit}>{n()}</i><i>two</i></>;
  const One = () => <i id="one" onClick={hit}>{n()}</i>;
  const Text = () => <>t<i dir="ltr">x</i></>;
`;
const parts = [
  '<Two />', '<One />', '<Text />', '<u>s</u>', '{n()}', 'text',
  '{[1, 2].map((x) => <i lang="en">{x}</i>)}',
  '{show(() => n() === 1, () => <><i>1</i><i onClick={hit}>2</i></>, () => <b>none</b>)}',
  '{each(list, (x) => <i>{x}</i>)}',
];

const visible = (element: Element) => element.innerHTML.replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');

/** What `App` shows, how many of its handlers ran, and the same after an update. */
async function use(jsx: string, html?: string): Promise<unknown[]> {
  const [n, setN] = signal(1);
  const [list, setList] = signal(['a', 'b']);
  const hit = vi.fn();
  const App = compileApp(jsx, { ...runtime, n, list, hit }, helpers);
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = html ?? '';
  const dispose = html === undefined ? runtime.render(App, container) : runtime.hydrate(App, container);
  const seen: unknown[] = [visible(container)];
  for (const element of container.querySelectorAll('i')) element.click();
  seen.push(hit.mock.calls.length);
  setN(2);
  setList(['c', 'a']);
  flushSync();
  seen.push(visible(container));
  dispose();
  container.remove();
  return seen;
}

async function expectSame(jsx: string): Promise<void> {
  const scope = { ...runtime, n: () => 1, list: () => ['a', 'b'], hit() {} };
  const { html } = await renderToString(compileApp(jsx, scope, helpers, 'ssr'));
  const unmarked = html.replace(/<!--(\/?mkt-slot.*?|slot)-->|<\/?mkt-slot.*?>| data-mkt-\w+(="\d+")?/g, '');
  expect(unmarked).not.toContain('mkt-');
  expect(await use(jsx, unmarked)).toEqual(await use(jsx));
}

it.each(parts)('with %s first', { timeout: 30_000 }, async (first) => {
  for (const second of parts) {
    await expectSame(`<section>${first}${second}</section>`);
    await expectSame(`<section><Two />${first}${second}</section>`);
  }
});

it('in a table', async () => {
  await expectSame('<table><tbody>{[1, 2].map((x) => <tr><td>{x}</td></tr>)}{show(() => n() === 1, () => <tr><td>{n()}</td></tr>)}</tbody></table>');
});
