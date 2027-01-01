/**
 * Components that put their content in `document.body`: the server sends only a
 * comment in their place, and the content is built when the page hydrates.
 */
import { afterEach, expect, it } from 'vitest';
import { flushSync, signal } from '@mikata/reactivity';
import { hydrate, render, show } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import * as ui from '@mikata/ui';
import { compileApp, mountClient, mountHydrated } from './compile-app';

const noop = () => {};
const actions = [{ id: 'a', label: 'A', onTrigger: noop }];

afterEach(() => {
  document.body.replaceChildren();
});

/** What is in the body, without the numbers of generated ids. */
function portals(): string {
  return document.body.innerHTML.replace(/(id|for|by|controls|descendant)="[^"]*"/g, '$1');
}

/** The HTML without the compiler's empty markers, which the server leaves out. */
function html(container: Element): string {
  return container.innerHTML.replaceAll('<!---->', '');
}

/** Attributes and inline styles of an element, in no particular order. */
function attributes(el: HTMLElement) {
  return {
    ...Object.fromEntries([...el.attributes].map(({ name, value }) => [name, value])),
    style: el.style.cssText.split(/;\s*/).sort(),
  };
}

const affix = '<Affix position={{ bottom: 10, right: 5 }} zIndex={3}><i>a</i></Affix>';

const cases: [name: string, jsx: string, comment: string, content: string][] = [
  ['Affix', affix, 'mkt-affix', '<i>a</i>'],
  ['Affix with several children', '<Affix><i>a</i><b>b</b></Affix>', 'mkt-affix', '<i>a</i><b>b</b>'],
  ['Affix with a component', '<Affix><Button onClick={noop}>a</Button></Affix>', 'mkt-affix', '</button>'],
  ['Modal', '<Modal title="t" footer={<u>f</u>} onClose={noop}><i>a</i></Modal>', 'mkt-modal', '<i>a</i>'],
  ['Modal with a component', '<Modal onClose={noop}><Button>a</Button></Modal>', 'mkt-modal', '</button>'],
  ['Drawer', '<Drawer size="200px" onClose={noop}><i>a</i></Drawer>', 'mkt-drawer', '<i>a</i>'],
  ['ConfirmModal', '<ConfirmModal onConfirm={noop} onCancel={noop}><i>a</i></ConfirmModal>', 'mkt-confirm-modal', '<i>a</i>'],
  ['Spotlight', '<Spotlight opened actions={actions} />', 'mkt-spotlight', 'mkt-spotlight__action'],
];

it.each(cases)('%s is a comment on the server and complete after hydration', async (_, jsx, comment, content) => {
  // The siblings look like the content, which must not take their nodes.
  const App = compileApp(
    `<main><i>x</i>${jsx}<i>y</i><Button>z</Button></main>`, { ...ui, noop, actions },
  );
  const client = mountClient(App);
  const clientPortals = portals();
  const clientHtml = html(client.container);
  expect(clientPortals).toContain(content);
  client.dispose();
  document.body.replaceChildren();

  const hydrated = await mountHydrated(App);
  expect(hydrated.serverHtml).toContain(`<i>x</i><!--${comment}--><i>y</i>`);
  expect(portals()).toBe(clientPortals);
  expect(html(hydrated.container)).toBe(clientHtml);
  hydrated.dispose();
  expect(document.body.innerHTML).toBe('');
});

it.each(cases)('%s passes the server\'s hydration check', async (_, jsx, comment) => {
  const App = compileApp(jsx, { ...ui, noop, actions });
  const { html: serverHtml } = await renderToString(App, { verifyHydration: true });
  expect(serverHtml).toBe(`<!--${comment}-->`);
});

it('content does not end up in the parent on the server', async () => {
  const App = compileApp('<Card><Modal onClose={noop}><Button>a</Button></Modal><p>y</p></Card>', { ...ui, noop });
  const { html: serverHtml } = await renderToString(App);
  expect(serverHtml).not.toContain('<button');
});

it('Affix has the same styles and theme after a client render and after hydration', async () => {
  const App = compileApp(`<ThemeProvider colorScheme="dark">${affix}</ThemeProvider>`, ui);
  const { html: serverHtml } = await renderToString(App);
  const mount = async (start: typeof render, content: string) => {
    document.body.innerHTML = `<div>${content}</div>`;
    const dispose = start(App, document.body.firstElementChild as HTMLElement);
    await Promise.resolve();
    const el = document.querySelector<HTMLElement>('body > .mkt-affix')!;
    const result = attributes(el);
    expect(el.style.bottom).toBe('10px');
    expect(el.style.right).toBe('5px');
    expect(el.style.zIndex).toBe('3');
    expect(el.dataset.mktColorScheme).toBe('dark');
    dispose();
    expect(document.querySelector('.mkt-affix')).toBeNull();
    return result;
  };
  expect(await mount(hydrate, serverHtml)).toEqual(await mount(render, ''));
});

it.each([
  ['toast', {}],
  ['loading toast', { loading: true }],
  ['toast with a component as its icon', { icon: () => ui.Badge({ children: 'b' }) }],
])('a %s shown during setup appears once, on the client', async (_, options) => {
  const App = compileApp('<main>{hello()}<span>y</span></main>', {
    hello: () => { ui.toast.show({ message: 'hi', duration: 0, ...options }); return 'x'; },
  });
  const { html: serverHtml } = await renderToString(App);
  expect(serverHtml).not.toContain('hi');
  expect(document.body.innerHTML).toBe('');
  const hydrated = await mountHydrated(App);
  expect(document.querySelectorAll('.mkt-toast')).toHaveLength(1);
  expect(hydrated.container.querySelector('main')!.textContent).toBe('xy');
  hydrated.dispose();
});

it.each([
  ['Affix', '<Affix><Button>a</Button></Affix>', '.mkt-affix'],
  ['Modal', '<Modal onClose={noop}><Button>a</Button></Modal>', '.mkt-modal'],
  ['Drawer', '<Drawer onClose={noop}><Button>a</Button></Drawer>', '.mkt-drawer'],
])('%s in a show() that starts open can be closed and opened after hydration', async (_, jsx, selector) => {
  const [open, setOpen] = signal(true);
  const App = compileApp(
    `<main><Button>x</Button>{show(open, () => ${jsx})}<Button>y</Button></main>`,
    { ...ui, noop, open, show },
  );
  const hydrated = await mountHydrated(App);
  const buttons = () => [...hydrated.container.querySelectorAll('button')].map((el) => el.textContent);
  for (const isOpen of [true, false, true]) {
    setOpen(isOpen);
    flushSync();
    expect(document.querySelectorAll(selector)).toHaveLength(isOpen ? 1 : 0);
    expect(document.querySelectorAll(`${selector} .mkt-button`)).toHaveLength(isOpen ? 1 : 0);
    expect(buttons()).toEqual(['x', 'y']);
  }
  hydrated.dispose();
  expect(document.querySelector(selector)).toBeNull();
});

const [who, setWho] = signal('Ann');
it.each([
  ['Modal', '.mkt-modal__body', 'onClose={noop}'],
  ['Drawer', '.mkt-drawer__body', 'onClose={noop}'],
  ['ConfirmModal', '.mkt-confirm-modal__copy', 'title="t" onConfirm={noop} onCancel={noop}'],
  ['Affix', '.mkt-affix', ''],
])('%s takes text, several children and nothing', async (name, selector, props) => {
  const count = 2;
  const list = ['a', 'b'];
  for (const [children, expected] of [
    ['text', 'text'],
    ['{count}', '2'],
    ['<i>a</i><b>b</b>', '<i>a</i><b>b</b>'],
    ['Hi{who()}<b>b</b>{false}{null}{count}', 'HiAnn<b>b</b>2'],
    ['<><i>a</i>b</>', '<i>a</i>b'],
    ['<p>x</p>{list.map((x) => <i>{x}</i>)}', '<p>x</p><i>a</i><i>b</i>'],
    ['{null}', ''],
  ]) {
    const App = compileApp(
      `<main><i>x</i><${name} ${props}>${children}</${name}><i>y</i></main>`,
      { ...ui, noop, count, list, who },
    );
    const content = () => html(document.querySelector(selector)!).replaceAll('<!--child-->', '');
    const client = mountClient(App);
    expect(content()).toBe(expected);
    client.dispose();
    const hydrated = await mountHydrated(App);
    expect(content()).toBe(expected);
    expect(html(hydrated.container)).toMatch(/^<main><i>x<\/i><!--[\w-]+--><i>y<\/i><\/main>$/);
    hydrated.dispose();
  }
});

it.each([
  ['Modal', '.mkt-modal__body', 'onClose={noop}'],
  ['Drawer', '.mkt-drawer__body', 'onClose={noop}'],
  ['ConfirmModal', '.mkt-confirm-modal__copy', 'title="t" onConfirm={noop} onCancel={noop}'],
  ['Affix', '.mkt-affix', ''],
])('%s updates its text', async (name, selector, props) => {
  const App = compileApp(`<${name} ${props}>{who()}</${name}>`, { ...ui, noop, who });
  for (const mount of [mountClient, mountHydrated]) {
    setWho('Ann');
    const { dispose } = await mount(App);
    const content = document.querySelector(selector)!;
    expect(content.textContent).toBe('Ann');
    setWho('Bob');
    flushSync();
    expect(content.textContent).toBe('Bob');
    dispose();
  }
});
