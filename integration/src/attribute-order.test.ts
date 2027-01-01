/** The last attribute in the source wins, also when a spread before or after it changes. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
import { createStore } from '@mikata/store';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
afterEach(() => { for (const { dispose } of mounted.splice(0)) dispose(); });

type Attributes = Record<string, string>;

function attributesOf(container: Element): Attributes {
  const { attributes } = container.firstElementChild!;
  // The space and semicolon at the end of a style do not matter.
  return Object.fromEntries([...attributes].map(({ name, value }) => [name, value.replace(/; ?$/, '')]));
}

function parse(html: string): Attributes {
  const container = document.createElement('div');
  container.innerHTML = html;
  return attributesOf(container);
}

/** `n()` and `s(name)` can change. `a` and `b` are spread, and have another value each time. */
const cases: [jsx: string, expected: (n: number) => Attributes][] = [
  // Fixed attributes after a spread.
  ['<p {...a({ class: "s", id: "s", title: "s" })} class="a" id="z">x</p>', (n) => ({ class: 'a', id: 'z', title: `s${n}` })],
  ['<p {...a({ className: "s" })} class="a">x</p>', () => ({ class: 'a' })],
  ['<p {...a({ class: "s" })} className="a">x</p>', () => ({ class: 'a' })],
  ['<label {...a({ htmlFor: "s" })} for="a">x</label>', () => ({ for: 'a' })],
  ['<label {...a({ for: "s" })} htmlFor="a">x</label>', () => ({ for: 'a' })],
  ['<p {...a({ tabIndex: 1 })} tabindex="5">x</p>', () => ({ tabindex: '5' })],
  ['<p {...a({ tabIndex: 1 })} tabIndex={5}>x</p>', () => ({ tabindex: '5' })],
  ['<p {...a({ "data-x": "s" })} data-x="a">x</p>', () => ({ 'data-x': 'a' })],
  ['<button {...a({ disabled: "s" })} disabled={false}>x</button>', () => ({})],
  ['<button {...{ disabled: n() === 2 }} disabled>x</button>', () => ({ disabled: '' })],
  ['<p {...{ hidden: true, title: s("t") }} hidden={false}>x</p>', (n) => ({ title: `t${n}` })],
  ['<svg {...a({ strokeWidth: "s", viewBox: "s" })} stroke-width="3" viewBox="0 0 1 1" />', () => ({ 'stroke-width': '3', viewBox: '0 0 1 1' })],
  ['<svg {...a({ "stroke-width": "s" })} strokeWidth="3" />', () => ({ 'stroke-width': '3' })],
  // Fixed attributes before one.
  ['<p class="a" id="z" {...a({ class: "s" })}>x</p>', (n) => ({ class: `s${n}`, id: 'z' })],
  ['<p class="a" {...undefined} {...null} id="z">x</p>', () => ({ class: 'a', id: 'z' })],
  // Attributes that are set at run time.
  ['<p {...a({ class: "s", title: "s" })} class={s("c")} title={s("t")}>x</p>', (n) => ({ class: `c${n}`, title: `t${n}` })],
  ['<p {...a({ class: "s", title: "s" })} class={fixed} title={fixed}>x</p>', () => ({ class: 'f', title: 'f' })],
  ['<p class={s("c")} title={s("t")} {...{ class: "b", title: "b" }}>x</p>', () => ({ class: 'b', title: 'b' })],
  ['<p class={fixed} title={fixed} {...a({ class: "s" })}>x</p>', (n) => ({ class: `s${n}`, title: 'f' })],
  ['<p title={s("t")} {...(n() === 2 ? { title: "b" } : {})}>x</p>', (n) => ({ title: n === 2 ? 'b' : `t${n}` })],
  // Several spreads.
  ['<p {...a({ title: "s", id: "s" })} {...{ title: "b" }}>x</p>', (n) => ({ title: 'b', id: `s${n}` })],
  ['<p {...{ title: "b" }} {...a({ title: "s", id: "s" })}>x</p>', (n) => ({ title: `s${n}`, id: `s${n}` })],
  ['<p {...a({ className: "s" })} {...{ class: "b" }}>x</p>', () => ({ class: 'b' })],
  ['<p {...a({ title: "s", id: "s" })} title="a" {...(n() === 2 ? { title: "b" } : {})} id="z">x</p>',
    (n) => ({ title: n === 2 ? 'b' : 'a', id: 'z' })],
  ['<p {...a({ title: "s" })} title={s("t")} {...a({ id: "s" })} id="z">x</p>', (n) => ({ title: `t${n}`, id: 'z' })],
  ['<p {...a({ hidden: "s" })} hidden={false} {...a({ id: "s" })}>x</p>', (n) => ({ id: `s${n}` })],
  // A style is replaced, like any other attribute.
  ['<p {...a({ style: { top: 0 } })} style="color: red">x</p>', () => ({ style: 'color: red' })],
  ['<p {...{ style: { top: n() + "px" } }} style={{ color: "red" }}>x</p>', () => ({ style: 'color: red' })],
  ['<p {...{ style: "top: 0px" }} style={{ width: n() + "px" }}>x</p>', (n) => ({ style: `width: ${n}px` })],
  ['<p style="color: red" {...{ style: { width: n() + "px" } }}>x</p>', (n) => ({ style: `width: ${n}px` })],
  ['<p style="color: red" {...{ style: n() === 2 ? "top: 0px" : { left: "0px" } }}>x</p>',
    (n) => ({ style: n === 2 ? 'top: 0px' : 'left: 0px' })],
  ['<p style={{ width: n() + "px" }} {...{ style: { color: "red" } }}>x</p>', () => ({ style: 'color: red' })],
  // What a spread no longer has is gone, or as it was without the spread.
  ['<p {...(n() === 2 ? {} : { title: "b", className: "b", style: { top: "0px" }, tabIndex: 1, "data-x": 1, hidden: true })}>x</p>',
    (n): Attributes => (n === 2 ? {} : { title: 'b', class: 'b', style: 'top: 0px', tabindex: '1', 'data-x': '1', hidden: '' })],
  ['<p {...(n() === 2 ? null : { title: "b" })}>x</p>', (n): Attributes => (n === 2 ? {} : { title: 'b' })],
  ['<label class="a" style="color: red" title="a" htmlFor="a" {...(n() === 2 ? {} : { className: "b", style: { top: "0px" }, title: "b", for: "b" })}>x</label>',
    (n) => (n === 2 ? { class: 'a', style: 'color: red', title: 'a', for: 'a' } : { class: 'b', style: 'top: 0px', title: 'b', for: 'b' })],
  ['<p class={fixed} title={fixed} {...(n() === 2 ? {} : { class: "b", title: "b" })}>x</p>',
    (n) => (n === 2 ? { class: 'f', title: 'f' } : { class: 'b', title: 'b' })],
  ['<button disabled {...(n() === 2 ? {} : { disabled: false })}>x</button>', (n): Attributes => (n === 2 ? { disabled: '' } : {})],
  ['<p {...(n() === 2 ? { class: "x" } : { className: "y" })}>x</p>', (n) => ({ class: n === 2 ? 'x' : 'y' })],
  ['<svg stroke-width="1" {...(n() === 2 ? {} : { strokeWidth: 2, viewBox: "0 0 1 1" })} />',
    (n): Attributes => (n === 2 ? { 'stroke-width': '1' } : { 'stroke-width': '2', viewBox: '0 0 1 1' })],
  ['<p {...a({ title: "s" })} {...(n() === 2 ? {} : { title: "b", id: "b" })}>x</p>',
    (n): Attributes => (n === 2 ? { title: 's2' } : { title: 'b', id: 'b' })],
];

function setUp(jsx: string) {
  const [n, setN] = signal(1);
  const s = (name: string) => name + n();
  const a = (props: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(props).map(([key, value]) => [key, value === 's' ? s('s') : value]));
  const scope = { ...runtime, n, s, a, fixed: 'f' };
  return {
    set: (value: number) => { setN(value); flushSync(); },
    dom: compileApp(jsx, scope),
    ssr: compileApp(jsx, scope, '', 'ssr'),
  };
}

describe.each(cases)('%s', (jsx, expected) => {
  it.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', async (_name, mount) => {
    const { dom, set } = setUp(jsx);
    const page = await mount(dom);
    mounted.push(page);
    for (const n of [1, 2, 3, 2]) {
      set(n);
      expect(attributesOf(page.container)).toEqual(expected(n));
    }
  });

  it('both server modes', async () => {
    const { dom, ssr, set } = setUp(jsx);
    for (const n of [1, 2]) {
      set(n);
      const { html } = await renderToString(ssr);
      expect(parse((await renderToString(dom)).html)).toEqual(expected(n));
      expect(parse(html)).toEqual(expected(n));
      const names = [...html.slice(0, html.indexOf('>')).matchAll(/ ([\w-]+)(?==|\s|\/?$)/g)].map(([, name]) => name!.toLowerCase());
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("hydrated from the HTML of generate: 'ssr'", async () => {
    const { dom, ssr, set } = setUp(jsx);
    const container = document.createElement('div');
    container.innerHTML = (await renderToString(ssr)).html;
    const element = container.firstElementChild;
    mounted.push({ container, dispose: runtime.hydrate(dom, container) });
    expect(container.firstElementChild).toBe(element);
    expect(attributesOf(container)).toEqual(expected(1));
    set(2);
    expect(attributesOf(container)).toEqual(expected(2));
  });
});

describe.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', (_name, mount) => {
  const open = async (jsx: string, scope: Record<string, unknown>) => {
    const page = await mount(compileApp(jsx, { ...runtime, ...scope }));
    mounted.push(page);
    document.body.append(page.container);
    return page.container.firstElementChild as HTMLInputElement;
  };

  it('a value is set once the input has its type and limits', async () => {
    const [value, setValue] = signal(300);
    const input = await open('<input {...model(value, setValue, "number")} type="range" min="200" max="500" />', { value, setValue });
    expect(input.value).toBe('300');
    setValue(450);
    flushSync();
    expect(input.value).toBe('450');
  });

  it('a value from a spread is not the default that comes after it', async () => {
    const [value, setValue] = signal('a');
    const input = await open('<input {...model(value, setValue)} defaultValue="d" />', { value, setValue });
    expect(input.value).toBe('a');
    setValue('b');
    flushSync();
    expect(input.value).toBe('b');
  });

  it('all handlers and refs are called', async () => {
    const calls: string[] = [];
    const log = (name: string) => () => { calls.push(name); };
    const element = await open(
      '<button ref={log("r0")} title={t()} {...{ onClick: log("1"), ref: log("r1") }} {...{ onClick: log("2"), ref: log("r2") }} onClick={log("3")}>x</button>',
      { log, t: () => 't' },
    );
    // The server's render calls them too.
    expect([...new Set(calls)].sort()).toEqual(['r0', 'r1', 'r2']);
    calls.length = 0;
    element.click();
    expect(calls.sort()).toEqual(['1', '2', '3']);
  });

  it('a key that is deleted from a store is gone', async () => {
    const [store, setStore] = createStore<{ props: Record<string, string> }>({ props: { title: 'a', id: 'b' } });
    const element = await open('<p lang="en" {...store.props} />', { store });
    setStore((draft) => { delete draft.props.title; });
    flushSync();
    expect(attributesOf(element.parentElement!)).toEqual({ lang: 'en', id: 'b' });
    setStore((draft) => { draft.props.lang = 'de'; });
    flushSync();
    expect(attributesOf(element.parentElement!)).toEqual({ lang: 'de', id: 'b' });
  });

  it('an input is empty once its spread has no value', async () => {
    const [on, setOn] = signal(true);
    const input = await open('<input {...(on() ? { value: "a" } : {})} />', { on });
    expect(input.value).toBe('a');
    setOn(false);
    flushSync();
    expect(input.value).toBe('');
  });

  it('a spread is evaluated once for each change', async () => {
    const [n, setN] = signal(1);
    const first = vi.fn(() => ({ title: 'a' + n() }));
    const second = vi.fn(() => ({ id: 'b' + n() }));
    await open('<p {...first()} {...second()} title="x" />', { first, second });
    first.mockClear();
    second.mockClear();
    setN(2);
    flushSync();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });
});

it('an element of another branch gets the fixed attributes that a spread does not have', async () => {
  const [on, setOn] = signal(true);
  const props = { class: 's', hidden: true, title: 't' };
  const App = compileApp(
    '<main>{on() ? <p class="b" hidden id="i">x</p> : <p {...props} class="a" hidden={false}>x</p>}</main>',
    { ...runtime, on, props },
  );
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  setOn(false);
  mounted.push({ container, dispose: runtime.hydrate(App, container) });
  expect(attributesOf(container.firstElementChild!)).toEqual({ class: 'a', title: 't' });
});
