/** The value of a `<select>` is on its options in HTML, and the DOM only takes it once they are there. */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { Select } from '@mikata/ui';
import { flushSync, reactive, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
let warn: MockInstance;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => {
  for (const { dispose } of mounted.splice(0)) dispose();
  warn.mockRestore();
});

const selectOf = (container: Element) => container.querySelector('select')!;
const chosen = (select: HTMLSelectElement) => [...select.selectedOptions].map((option) => option.value).join();
const parse = (html: string) => {
  const page = document.createElement('div');
  page.innerHTML = html;
  return selectOf(page);
};

const list = ['a', 'b "&<', 'c'];
const fixed = '<option value="a">A</option><option value={"b \\"&<"}>B</option><option value="c">C</option>';
const options: [name: string, jsx: string][] = [
  ['fixed options', fixed],
  ['groups', '<optgroup label="g"><option>a</option></optgroup><optgroup label="h">{list.slice(1).map((x) => <option>{x}</option>)}</optgroup>'],
  ['an array', '{list.map((x) => <option value={x}>{x}!</option>)}'],
  ['an array without values', '{list.map((x) => <option> {x} </option>)}'],
  ['each()', '{each(() => list, (x) => <option data-value="c" value={x} title="a > b">x</option>)}'],
  ['fixed ones around a slot', '<option value="0">0</option>{items().map((x) => <option>{x}</option>)}<option value="1">1</option>'],
  ['show()', '{show(() => true, () => <><option>a</option><option>{list[1]}</option></>)}<option>c</option>'],
  ['a component', '<Options />'],
  ['another one marked', '<option value="a" selected>A</option>{list.slice(1).map((x) => <option value={x}>{x}</option>)}'],
];
const helpers = 'function Options() { return <>{list.map((x) => <option value={x}>{x}</option>)}</>; }';
const selects: [name: string, open: string][] = [
  ['value', '<select class="s" value={v()}>'],
  ['a spread', '<select {...{ value: v(), name: "n" }}>'],
  ['model()', '<select {...model(v, set, "select")}>'],
  ['defaultValue', '<select defaultValue={v()}>'],
  ['defaultValue in a spread', '<select {...{ defaultValue: v() }}>'],
];

describe.each(selects)('%s', (kind, open) => {
  it.each(options)('%s', async (_name, children) => {
    const jsx = `<main>${open}${children}</select></main>`;
    const [v, set] = signal(list[1]!);
    const scope = { ...runtime, list, v, set, items: () => list };
    const App = compileApp(jsx, scope, helpers);
    const client = mountClient(App);
    const hydrated = await mountHydrated(App);
    mounted.push(client, hydrated);

    for (const html of [hydrated.serverHtml, (await renderToString(compileApp(jsx, scope, helpers, 'ssr'))).html]) {
      expect(chosen(parse(html)), html).toBe(list[1]);
      expect(html.match(/ selected/g), html).toHaveLength(1);
      expect(html).not.toMatch(/<select[^>]* (default)?value/i);
    }
    await renderToString(App, { verifyHydration: true });
    expect(warn).not.toHaveBeenCalled();

    for (const { container } of [client, hydrated]) expect(chosen(selectOf(container))).toBe(list[1]);
    set('c');
    flushSync();
    for (const { container } of [client, hydrated]) {
      expect(chosen(selectOf(container))).toBe('c');
      expect(selectOf(container).hasAttribute('defaultvalue')).toBe(false);
    }
  });
});

it.each(['value', 'defaultValue'])('several options: %s', async (name) => {
  const jsx = `<select multiple ${name}={v()}>{["a", 2, "c"].map((x) => <option value={x}>{x}</option>)}</select>`;
  const [v, set] = signal<unknown[]>(['a', 2]);
  const App = compileApp(jsx, { v });
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  mounted.push(client, hydrated);
  expect(chosen(parse(hydrated.serverHtml))).toBe('a,2');
  expect(chosen(parse((await renderToString(compileApp(jsx, { v }, '', 'ssr'))).html))).toBe('a,2');
  for (const next of [['a', 2], ['c'], []]) {
    set(next);
    flushSync();
    for (const { container } of [client, hydrated]) expect(chosen(selectOf(container))).toBe(next.join());
  }
});

it('numbers, and a value that no option has', async () => {
  const at = async (jsx: string) => {
    const html = await Promise.all((['dom', 'ssr'] as const).map(async (generate) => (await renderToString(compileApp(jsx, {}, '', generate))).html));
    expect(html[1]).toBe(html[0]);
    return html[0];
  };
  expect(await at('<select value={2}><option>1</option><option>2</option><option>2</option></select>'))
    .toBe('<select><option>1</option><option selected>2</option><option>2</option></select>');
  expect(await at('<select value="x"><option>1</option><option selected>2</option></select>'))
    .toBe('<select><option>1</option><option selected>2</option></select>');
  expect(await at('<select value={undefined}><option>1</option></select>')).toBe('<select><option>1</option></select>');
  expect(await at('<select value=""><option value="1">1</option><option value="">-</option></select>'))
    .toBe('<select><option value="1">1</option><option value selected>-</option></select>');
});

it('a choice made before hydration stays with a default, and a reset goes back to it', async () => {
  const App = compileApp('<form><select defaultValue="b"><option>a</option><option>b</option><option>c</option></select></form>', {});
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  const select = selectOf(container);
  select.value = 'c';
  mounted.push({ container, dispose: runtime.hydrate(App, container) });
  expect(selectOf(container)).toBe(select);
  expect(select.value).toBe('c');
  container.querySelector('form')!.reset();
  expect(select.value).toBe('b');
});

it('rows of a list have their own values', () => {
  const rows = reactive([{ id: 1, v: 'b' }, { id: 2, v: 'c' }]);
  const client = mountClient(compileApp(
    '<main>{each(() => rows, (row) => <select value={row.v}>{["a", "b", "c"].map((x) => <option>{x}</option>)}</select>)}</main>',
    { ...runtime, rows },
  ));
  mounted.push(client);
  const values = () => [...client.container.querySelectorAll('select')].map(chosen).join();
  expect(values()).toBe('b,c');
  rows[0]!.v = 'a';
  flushSync();
  expect(values()).toBe('a,c');
});

it.each(['value', 'defaultValue'])('the Select component: %s', async (name) => {
  const App = compileApp(`<Select ${name}="b" data={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />`, { Select });
  const hydrated = await mountHydrated(App);
  mounted.push(hydrated);
  expect(hydrated.serverHtml).toContain('<option value="a">A</option><option value="b" selected>B</option>');
  expect(hydrated.serverHtml).not.toMatch(/<select[^>]* value/);
  expect(selectOf(hydrated.container).value).toBe('b');
  expect(warn).not.toHaveBeenCalled();
});

describe('options that change after the value was set', () => {
  /** When the browser has told the page about the changes. */
  const changed = async () => { flushSync(); await Promise.resolve(); await new Promise((done) => setTimeout(done)); };
  const lists: [name: string, children: string][] = [
    ['each()', '{each(l, (x) => <option>{x}</option>)}'],
    ['map()', '{l().map((x) => <option value={x}>{x}</option>)}'],
    ['show()', '{show(() => l().length, () => <><option>a</option><option>b</option><option>c</option></>)}'],
    ['after a placeholder', '<option value="">-</option>{l().map((x) => <option>{x}</option>)}'],
    ['in a group', '<optgroup label="g">{each(l, (x) => <option>{x}</option>)}</optgroup>'],
  ];
  const mounts = [['client', mountClient], ['hydrated', mountHydrated]] as const;

  const setUp = async (mount: (typeof mounts)[number][1], open: string, children: string, first: string[] = []) => {
    const [l, setL] = signal(first);
    const [v, set] = signal<string | undefined>('b');
    const App = compileApp(`<form>${open}${children}</select></form>`, { ...runtime, l, v, set });
    const page = await mount(App);
    mounted.push(page);
    document.body.append(page.container);
    const select = selectOf(page.container);
    const choose = (value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    return { select, choose, v, set, load: (...items: string[]) => { setL(items); return changed(); } };
  };
  afterEach(() => { document.body.textContent = ''; });

  describe.each(mounts)('%s', (_name, mount) => {
    describe.each(selects)('%s', (_kind, open) => {
      it.each(lists)('%s', async (_list, children) => {
        const { select, load } = await setUp(mount, open, children);
        await load('a', 'b', 'c');
        expect(select.value).toBe('b');
      });
    });

    it('keeps the value when all options are made again', async () => {
      const { select, load, set } = await setUp(mount, '<select value={v()}>', lists[1]![1], ['a', 'b', 'c']);
      await load('c', 'b', 'a');
      expect(select.value).toBe('b');
      set('c');
      await load('a', 'b', 'c');
      expect(select.value).toBe('c');
    });

    it.each(['value', 'defaultValue'])('keeps what the user chose: %s', async (name) => {
      const { select, choose, load } = await setUp(mount, `<select ${name}={v()}>`, lists[0]![1], ['a', 'c']);
      choose('c');
      await load('a', 'b', 'c');
      expect(select.value).toBe('c');
    });

    it('follows model() after a choice', async () => {
      const { select, choose, load, v } = await setUp(mount, '<select {...model(v, set, "select")}>', lists[1]![1], ['a', 'b', 'c']);
      choose('c');
      expect(v()).toBe('c');
      await load('a', 'b', 'c', 'd');
      expect(select.value).toBe('c');
    });

    it('selects several', async () => {
      const { select, load } = await setUp(mount, '<select multiple value={["a", v()]}>', lists[0]![1]);
      await load('a', 'b', 'c');
      expect(chosen(select)).toBe('a,b');
    });

    it('resets to a default that came later', async () => {
      const { select, choose, load } = await setUp(mount, '<select defaultValue="b">', lists[0]![1]);
      await load('a', 'b', 'c');
      choose('c');
      select.form!.reset();
      expect(select.value).toBe('b');
    });

    it('lets the browser choose without a value', async () => {
      const { select, load, set } = await setUp(mount, '<select value={v()}>', lists[0]![1]);
      set(undefined);
      await load('a', 'b');
      expect(select.value).toBe('a');
    });
  });
});
