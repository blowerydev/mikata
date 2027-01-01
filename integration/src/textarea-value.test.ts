/** The value of a `<textarea>` is its text in HTML: browsers ignore a `value` attribute on it. */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { Textarea } from '@mikata/ui';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
let warn: MockInstance;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => {
  for (const { dispose } of mounted.splice(0)) dispose();
  warn.mockRestore();
});

const parse = (html: string) => {
  const page = document.createElement('div');
  page.innerHTML = html;
  return page.querySelector('textarea')!;
};

const cases: [jsx: string][] = [
  ['<textarea value={v()} />'],
  ['<textarea value={v()} rows={2} class="a" name="n" />'],
  ['<textarea {...{ value: v(), rows: 2 }} />'],
  ['<textarea {...{ value: "other" }} value={v()} />'],
  ['<textarea value="other" {...{ value: v() }} />'],
  ['<textarea {...{ defaultValue: "other" }} value={v()} />'],
  ['<textarea defaultValue={v()} />'],
  ['<textarea {...{ defaultValue: v() }} />'],
  ['<textarea>{v()}</textarea>'],
  ['<div><b>1</b><textarea value={v()} /><b>{v()}</b></div>'],
  ['<textarea {...model(v, set)} />'],
];
const values = ['text', 'a & <b>"</textarea><i>', '\nfirst line is empty', '\n\n two', ' spaces ', '', '0'];

describe.each(cases)('%s', (jsx) => {
  it.each(values)('%j', async (value) => {
    const [v, set] = signal(value);
    const scope = { ...runtime, v, set };
    const App = compileApp(jsx, scope);
    const client = mountClient(App);
    const hydrated = await mountHydrated(App);
    mounted.push(client, hydrated);

    for (const html of [hydrated.serverHtml, (await renderToString(compileApp(jsx, scope, '', 'ssr'))).html]) {
      const textarea = parse(html);
      expect(textarea.value, html).toBe(value);
      expect(textarea.hasAttribute('value'), html).toBe(false);
    }
    await renderToString(App, { verifyHydration: true });
    expect(warn).not.toHaveBeenCalled();

    for (const next of [value, 'next']) {
      set(next);
      flushSync();
      for (const { container } of [client, hydrated]) expect(container.querySelector('textarea')!.value).toBe(next);
    }
  });
});

it('fixed values, numbers and booleans', async () => {
  for (const [jsx, value] of [
    ['<textarea value="a" />', 'a'], ['<textarea value="" />', ''], ['<textarea defaultValue="a" />', 'a'],
    ['<textarea value={5} />', '5'], ['<textarea value={yes} />', 'true'],
    ['<textarea value={none} />', ''], ['<textarea rows={3} />', ''], ['<textarea>fixed</textarea>', 'fixed'],
  ]) {
    for (const generate of ['dom', 'ssr'] as const) {
      const { html } = await renderToString(compileApp(jsx!, { yes: true, none: undefined }, '', generate));
      expect(parse(html).value, `${generate}: ${jsx}`).toBe(value);
      expect(html).not.toContain('value');
    }
  }
});

it('a value replaces the children', async () => {
  const App = compileApp('<textarea value={v}>{c}</textarea>', { v: 'value', c: 'child' });
  const AppSSR = compileApp('<textarea value={v}>{c}</textarea>', { v: 'value', c: 'child' }, '', 'ssr');
  for (const app of [App, AppSSR]) expect(parse((await renderToString(app)).html).value).toBe('value');
});

it('an input keeps its attribute', async () => {
  const { html } = await renderToString(compileApp('<input {...{ value: "a" }} />', {}, '', 'ssr'));
  expect(html).toBe('<input value="a">');
});

it('the client empties it if only the server had a value', async () => {
  let value: string | undefined = 'server';
  const App = compileApp('<textarea value={v()} />', { v: () => value });
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  value = undefined;
  mounted.push({ container, dispose: runtime.hydrate(App, container) });
  expect(container.querySelector('textarea')!.value).toBe('');
});

it('the Textarea component', async () => {
  const App = compileApp('<Textarea label="L" value={v()} />', { Textarea, v: () => '\na <b>' });
  const hydrated = await mountHydrated(App);
  mounted.push(hydrated);
  expect(parse(hydrated.serverHtml).value).toBe('\na <b>');
  expect(hydrated.serverHtml).not.toContain('value=');
  expect(hydrated.container.querySelector('textarea')!.value).toBe('\na <b>');
  expect(warn).not.toHaveBeenCalled();
});
