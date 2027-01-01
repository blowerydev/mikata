/** How a boolean, undefined and null are written: as a word, as an attribute without a value, or not at all. */
import { afterEach, describe, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
afterEach(() => { for (const { dispose } of mounted.splice(0)) dispose(); });

const attributesOf = (container: Element) =>
  Object.fromEntries([...container.firstElementChild!.attributes].map(({ name, value }) => [name, value]));

const aria = (on: boolean) => ({ 'aria-pressed': String(on) });
const cases: [jsx: string, expected: (on: boolean) => Record<string, string>][] = [
  ['<button aria-pressed={on()} />', aria],
  ['<button {...{ "aria-pressed": on() }} />', aria],
  ['<button {...{ "aria-pressed": !on() }} aria-pressed={on()} />', aria],
  ['<button {...{ "aria-pressed": on() }} aria-pressed={false} />', () => aria(false)],
  ['<button aria-pressed {...{ "aria-pressed": on() }} />', aria],
  ['<button aria-pressed={yes} aria-busy={no} />', () => ({ 'aria-pressed': 'true', 'aria-busy': 'false' })],
  ['<button aria-pressed={true} aria-busy={false} aria-atomic />', () => ({ 'aria-pressed': 'true', 'aria-busy': 'false', 'aria-atomic': 'true' })],
  ['<button aria-pressed="mixed" aria-level={2} aria-label="" />', () => ({ 'aria-pressed': 'mixed', 'aria-level': '2', 'aria-label': '' })],
  ['<button aria-label={on() ? "a" : undefined} aria-current={null} />', (on) => (on ? { 'aria-label': 'a' } : {})],
  ['<svg aria-hidden={on()} />', (on) => ({ 'aria-hidden': String(on) })],
  ['<svg aria-hidden={true} {...{ "aria-busy": on() }} />', (on) => ({ 'aria-hidden': 'true', 'aria-busy': String(on) })],
  // Styles select these with `[data-active]`.
  ['<button data-active={on()} />', (on) => (on ? { 'data-active': '' } : {})],
  ['<button {...{ "data-active": on() }} />', (on) => (on ? { 'data-active': '' } : {})],
  ['<button data-a={true} data-b={false} data-c />', () => ({ 'data-a': '', 'data-c': '' })],
  ['<button hidden={on()} disabled={false} />', (on) => (on ? { hidden: '' } : {})],
  // Browsers take `draggable=""` for "auto", and these are not off when they are left out.
  ['<p draggable={true} spellcheck={true} contentEditable={true} />', () => ({ draggable: 'true', spellcheck: 'true', contenteditable: 'true' })],
  ['<p draggable={false} spellcheck={false} contenteditable={false} />', () => ({ draggable: 'false', spellcheck: 'false', contenteditable: 'false' })],
  ['<p draggable spellcheck="false" />', () => ({ draggable: 'true', spellcheck: 'false' })],
  ['<p draggable={on()} spellcheck={on()} contentEditable={on()} />',
    (on) => ({ draggable: String(on), spellcheck: String(on), contenteditable: String(on) })],
  ['<p {...{ draggable: on() }} spellcheck={false} />', (on) => ({ draggable: String(on), spellcheck: 'false' })],
  // Not "undefined", "null" or 0.
  ...['undefined', 'null'].flatMap((none): typeof cases => [
    [`<a title={on() ? "a" : ${none}} id={on() ? "b" : ${none}} href={on() ? "/c" : ${none}} tabIndex={on() ? 1 : ${none}} />`,
      (on) => (on ? { title: 'a', id: 'b', href: '/c', tabindex: '1' } : {})],
    [`<label htmlFor={on() ? "a" : ${none}} draggable={on() ? true : ${none}} hidden={on() ? true : ${none}} />`,
      (on) => (on ? { for: 'a', draggable: 'true', hidden: '' } : {})],
    [`<a title={${none}} {...{ id: ${none}, lang: on() ? "en" : ${none} }} />`, (on) => (on ? { lang: 'en' } : {})],
    [`<input maxLength={on() ? 5 : ${none}} type={on() ? "email" : ${none}} placeholder={${none}} />`,
      (on) => (on ? { maxlength: '5', type: 'email' } : {})],
    [`<svg viewBox={on() ? "0 0 1 1" : ${none}} id={on() ? "a" : ${none}} />`, (on) => (on ? { viewBox: '0 0 1 1', id: 'a' } : {})],
  ]),
];

describe.each(cases)('%s', (jsx, expected) => {
  const setUp = () => {
    const [on, setOn] = signal(true);
    const scope = { ...runtime, on, yes: true, no: false };
    return {
      set: (value: boolean) => { setOn(value); flushSync(); },
      dom: compileApp(jsx, scope),
      ssr: compileApp(jsx, scope, '', 'ssr'),
    };
  };

  it.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', async (_name, mount) => {
    const { dom, set } = setUp();
    const page = await mount(dom);
    mounted.push(page);
    for (const on of [true, false, true]) {
      set(on);
      expect(attributesOf(page.container)).toEqual(expected(on));
    }
  });

  it('both server modes', async () => {
    const { dom, ssr, set } = setUp();
    for (const on of [true, false]) {
      set(on);
      for (const App of [dom, ssr]) {
        const container = document.createElement('div');
        container.innerHTML = (await renderToString(App)).html;
        expect(attributesOf(container)).toEqual(expected(on));
      }
    }
  });
});

describe.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s: a property without a value', (_name, mount) => {
  const open = async <T extends Element = HTMLInputElement>(jsx: string, scope: Record<string, unknown> = {}) => {
    const [on, setOn] = signal(true);
    const page = await mount(compileApp(jsx, { ...runtime, on, ...scope }));
    mounted.push(page);
    return { element: page.container.firstElementChild as T, off: () => { setOn(false); flushSync(); } };
  };

  it.each(['undefined', 'null'])('empties an input, a textarea and a select: %s', async (none) => {
    for (const [jsx, value] of [
      [`<input value={on() ? "a" : ${none}} />`, 'a'],
      [`<textarea value={on() ? "a" : ${none}} />`, 'a'],
      [`<select value={on() ? "b" : ${none}}><option>a</option><option>b</option></select>`, 'b'],
    ] as const) {
      const { element, off } = await open(jsx);
      expect(element.value).toBe(value);
      off();
      expect(element.value).toBe('');
    }
  });

  it('leaves the default of an input', async () => {
    const { element } = await open('<input value={undefined} defaultValue={text} />', { text: 'd' });
    expect(element.value).toBe('d');
  });

  it('unchecks a checkbox, which keeps its value', async () => {
    const { element, off } = await open('<input type="checkbox" checked={on() ? true : undefined} value={undefined} />');
    expect(element.checked).toBe(true);
    off();
    expect(element.checked).toBe(false);
    expect(element.value).toBe('on');
  });

  it('removes the text of an element', async () => {
    const { element, off } = await open('<p textContent={on() ? "a" : undefined} />');
    off();
    expect(element.textContent).toBe('');
    const html = await open('<p innerHTML={on() ? "<b>a</b>" : undefined} />');
    html.off();
    expect(html.element.innerHTML).toBe('');
  });

  it('leaves the value of an option to its text', async () => {
    const { element } = await open<HTMLOptionElement>('<option value={undefined}>a</option>');
    expect(element.value).toBe('a');
  });
});

it('a custom element gets undefined and null in its own properties', () => {
  customElements.define('x-values', class extends HTMLElement { data: unknown = 1; label: unknown = 'a'; });
  const [value, setValue] = signal<unknown>({ a: 1 });
  const page = mountClient(compileApp('<x-values data={value()} label={value()} title={value() ? "t" : undefined} />', { ...runtime, value }));
  mounted.push(page);
  const element = page.container.firstElementChild as HTMLElement & { data: unknown; label: unknown };
  expect(element.data).toEqual({ a: 1 });
  for (const none of [undefined, 'text', null]) {
    setValue(none);
    flushSync();
    expect([element.data, element.label]).toEqual([none, none]);
    expect(element.hasAttribute('title')).toBe(!!none);
  }
});

it('a name that every object has is not looked up as an attribute', () => {
  const removed: unknown[] = [];
  const element = document.createElement('p');
  element.removeAttribute = (name) => { removed.push(name); };
  runtime._setProp(element, 'constructor', null);
  expect(removed).toEqual(['constructor']);
});

it('text that was typed before hydration stays in an input without a value', async () => {
  const App = compileApp('<input value={text} />', { ...runtime, text: undefined });
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  const input = container.firstElementChild as HTMLInputElement;
  input.value = 'typed';
  mounted.push({ container, dispose: runtime.hydrate(App, container) });
  expect(container.firstElementChild).toBe(input);
  expect(input.value).toBe('typed');
});
