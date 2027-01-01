/** Children of components and fragments that read signals update on their own, without rebuilding their siblings. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { hydrate } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import * as ui from '@mikata/ui';
import { flushSync, onCleanup as runtimeCleanup, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
  document.body.textContent = '';
});

const mounts = { client: mountClient, hydrated: mountHydrated };
const helpers = `
  function Plain(props) { return <p>{props.children}</p>; }
  function Pass(props) { return <Plain>{props.children}</Plain>; }
  function Frag() { return <>{n()}<b>b</b>{n() % 2 ? <i>odd</i> : null}</>; }
`;

const UI = [
  'ActionIcon', 'Alert', 'Anchor', 'AspectRatio', 'AvatarGroup', 'BackgroundImage', 'Badge', 'Blockquote', 'Box', 'Button',
  'ButtonGroup', 'Card', 'CardSection', 'Center', 'Chip', 'ChipGroup', 'Code', 'ColorSwatch', 'Container', 'Dropzone',
  'Fieldset', 'Flex', 'Grid', 'GridCol', 'Group', 'Indicator', 'Kbd', 'List', 'ListItem', 'Mark', 'NavLink', 'Notification', 'Overlay',
  'Paper', 'ScrollArea', 'SimpleGrid', 'Spoiler', 'Stack', 'Text', 'ThemeIcon', 'Title', 'Tooltip', 'UnstyledButton',
  'VisuallyHidden', 'ThemeProvider',
];
const wrappers: [string, string, string][] = [
  ...UI.filter((name) => name in ui).map((name): [string, string, string] => [name, `<${name} color="red" label="l" title="t" src="/a.png">`, `</${name}>`]),
  ['Collapse', '<Collapse in={true}>', '</Collapse>'],
  ['Popover', '<Popover target={<u>t</u>} opened={true}>', '</Popover>'],
  ['AppShell', '<AppShell>', '</AppShell>'],
  ['a component', '<Plain>', '</Plain>'],
  ['two components', '<Pass>', '</Pass>'],
  ['ErrorBoundary', '<ErrorBoundary fallback={() => <p>e</p>}>', '</ErrorBoundary>'],
  ['Suspense', '<Suspense fallback={<p>f</p>}>', '</Suspense>'],
];

/** What is rendered for the children: everything but the component's own text. */
const textOf = (root: Element): string => (root.querySelector('main') ?? root).textContent!;

describe.each(Object.entries(mounts))('%s', (_, mount) => {
  it.each(wrappers)('%s', async (_name, open, close) => {
    const contents: [string, (n: number) => string][] = [
      ['{n()}', (n) => `${n}`],
      ['<b>b</b>{n()}<b>c</b>', (n) => `b${n}c`],
      ['{n()}<b>b</b>', (n) => `${n}b`],
      ['x {n()} y <b>b</b>', (n) => `x ${n} y b`],
      ['<b>b</b>{n() % 2 ? <i>odd</i> : "even"}<b>c</b>', (n) => `b${n % 2 ? 'odd' : 'even'}c`],
      ['<b>b</b>{n() % 2 ? null : <><i>1</i><i>2</i></>}<b>c</b>', (n) => `b${n % 2 ? '' : '12'}c`],
      ['{[1, 2, 3].slice(0, n()).map((x) => <i>{x}</i>)}<b>b</b>', (n) => `${'123'.slice(0, n)}b`],
      ['<b>b</b>{n() && show(() => n() % 2, () => <i>odd</i>)}', (n) => `b${n ? (n % 2 ? 'odd' : '') : '0'}`],
    ];
    for (const [children, expected] of contents) {
      const [n, setN] = signal(1);
      const App = compileApp(`<main>${open}${children}${close}</main>`, { ...runtime, ...ui, n }, helpers);
      const page = await mount(App);
      mounted.push(page);
      const first = textOf(page.container);
      expect(first, children).toContain(expected(1));
      const before = first.slice(0, first.indexOf(expected(1)));
      const after = first.slice(before.length + expected(1).length);
      const b = [...page.container.querySelectorAll('b')];
      for (const count of [2, 3, 0, 1, 2]) {
        setN(count);
        flushSync();
        expect(textOf(page.container), `${children} at ${count}`).toBe(before + expected(count) + after);
        expect([...page.container.querySelectorAll('b')]).toEqual(b);
        b.forEach((el, i) => expect(page.container.querySelectorAll('b')[i]).toBe(el));
      }
    }
  });

  it('updates the children of a fragment', async () => {
    const [n, setN] = signal(1);
    const page = await mount(compileApp('<main><Frag/><u>u</u></main>', { ...runtime, n }, helpers));
    mounted.push(page);
    const b = page.container.querySelector('b');
    expect(textOf(page.container)).toBe('1boddu');
    setN(2);
    flushSync();
    expect(textOf(page.container)).toBe('2bu');
    expect(page.container.querySelector('b')).toBe(b);
  });

  it('keeps the focus and the text of an input next to it', async () => {
    const [n, setN] = signal(1);
    const page = await mount(compileApp('<Stack>{n() > 1 ? <i>error</i> : null}<TextInput /></Stack>', { ...ui, n }));
    mounted.push(page);
    document.body.appendChild(page.container);
    const input = page.container.querySelector('input')!;
    input.value = 'typed';
    input.focus();
    setN(2);
    flushSync();
    expect(page.container.querySelector('i')).not.toBeNull();
    expect(page.container.querySelector('input')).toBe(input);
    expect(document.activeElement).toBe(input);
  });

  it('disposes what it replaces, and stops with the component', async () => {
    const [n, setN] = signal(1);
    const [on, setOn] = signal(true);
    const log: string[] = [];
    const scope = { ...runtime, ...ui, n, on, made: (x: number) => { log.push(`+${x}`); runtimeCleanup(() => log.push(`-${x}`)); return ''; } };
    const page = await mount(compileApp(
      '<main>{on() && <Stack>{n() && <Made n={n()} />}<b>b</b></Stack>}</main>', scope,
      'function Made(props) { return <i>{made(props.n)}</i>; }',
    ));
    mounted.push(page);
    log.length = 0;
    setN(0);
    flushSync();
    expect(log).toEqual(['-1']);
    setN(2);
    flushSync();
    setOn(false);
    flushSync();
    expect(log).toEqual(['-1', '+2', '-2']);
    setN(3);
    flushSync();
    expect(log).toEqual(['-1', '+2', '-2']);
  });

  it('wires chips that are added later', async () => {
    const [n, setN] = signal(1);
    const changes: unknown[] = [];
    const page = await mount(compileApp(
      '<ChipGroup onChange={change}><Chip value="a">a</Chip>{n() > 1 ? <Chip value="b">b</Chip> : null}</ChipGroup>',
      { ...ui, n, change: (value: unknown) => changes.push(value) },
    ));
    mounted.push(page);
    setN(2);
    flushSync();
    const inputs = [...page.container.querySelectorAll('input')];
    expect(inputs.map((input) => input.type)).toEqual(['radio', 'radio']);
    expect(inputs[0]!.name).toBe(inputs[1]!.name);
    inputs[1]!.checked = true;
    inputs[1]!.dispatchEvent(new Event('change'));
    expect(changes).toEqual(['b']);
  });
});

const places: [string, string, string][] = [
  ['a component', '<Plain>{() => n()}<b>b</b></Plain>', '1b'],
  ['a UI component', '<Stack>{() => n()}<b>b</b></Stack>', '1b'],
  ['a fragment', '<main><>{() => n()}<b>b</b></></main>', '1b'],
  ['an array', '<main>{[() => n(), "b"]}</main>', '1b'],
  ['an array of a component', '<Stack>{[() => n(), "b"]}</Stack>', '1b'],
  ['a function in a function', '<main>{[() => () => n(), "b"]}</main>', '1b'],
];
it.each(places)('runs a function in %s', async (_, jsx, first) => {
  for (const mount of [mountClient, mountHydrated]) {
    const [n, setN] = signal(1);
    const page = await mount(compileApp(jsx, { ...runtime, ...ui, n }, helpers));
    mounted.push(page);
    expect(page.container.textContent).toBe(first);
    setN(2);
    flushSync();
    expect(page.container.textContent).toBe(first.replace('1', '2'));
  }
});

it('leaves functions among the children to a component that uses them itself', () => {
  const { container } = mountClient(compileApp(
    '<Calls>{(x) => <i>{x}</i>}{() => <b>b</b>}</Calls>', {},
    'function Calls(props) { const [a, b] = props.children; return <p>{a("a")}{b()}</p>; }',
  ));
  expect(container.innerHTML).toContain('<i>a</i>');
  expect(container.textContent).toBe('ab');
});

it.each(wrappers.slice(-4, -2))('adopts what string rendering sent for %s', async (_, open, close) => {
  const jsx = `<main>${open}<b>b</b>{n()}<b>c</b>{n() % 2 ? <i>odd</i> : null}<b>d</b>${close}</main>`;
  const [n, setN] = signal(1);
  const scope = { ...runtime, ...ui, n };
  const { html } = await renderToString(compileApp(jsx, scope, helpers, 'ssr'));
  const container = document.createElement('div');
  container.innerHTML = html;
  expect(container.textContent).toBe('b1coddd');
  mounted.push({ container, dispose: hydrate(compileApp(jsx, scope, helpers), container) });
  expect(container.textContent).toBe('b1coddd');
  for (const count of [2, 3, 4]) {
    setN(count);
    flushSync();
    expect(container.textContent).toBe(`b${count}c${count % 2 ? 'odd' : ''}d`);
  }
});

it('is a plain value when nothing in it can change', () => {
  const App = compileApp('<Stack>{text()}<b>b</b></Stack>', { ...ui, text: () => 'a' });
  const { container } = mountClient(App);
  expect(container.innerHTML).toContain('>a<b>b</b></div>');
});
