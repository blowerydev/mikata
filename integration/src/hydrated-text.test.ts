/** Text between the children of a component or fragment: the same on the client and after hydration. */
import { expect, it } from 'vitest';
import * as ui from '@mikata/ui';
import { Form } from '@mikata/kit/form';
import { flushSync, signal } from '@mikata/reactivity';
import { ErrorBoundary, show } from '@mikata/runtime';
import { compileApp, mountClient, mountHydrated } from './compile-app';

const scope = {
  ...ui, Form, ErrorBoundary, show,
  name: () => 'Ann', first: 'A', last: 'B', no: false, list: ['x', 'y'],
};

/** The HTML without comments and slots, which differ by design. */
function html(container: Element): string {
  return container.innerHTML.replace(/<!--.*?-->|<\/?mkt-slot[^>]*>/g, '');
}

const content = (inner: string) => inner.replace(/ (class|data-color)="[^"]*"/g, '');

const children: [jsx: string, expected: string][] = [
  ['Hi {name()}, <b>b</b> end', 'Hi Ann, <b>b</b> end'],
  ['<b>a</b> <i>b</i>', '<b>a</b> <i>b</i>'],
  ['{first} {last}', 'A B'],
  ['<b>a</b> {no} {null} <i>b</i>', '<b>a</b>   <i>b</i>'],
  ['Hi <Mark>a</Mark> <Mark>b</Mark> end', 'Hi <mark>a</mark> <mark>b</mark> end'],
  ['Hi {list.map((x) => <u>{x}</u>)} end', 'Hi <u>x</u><u>y</u> end'],
  ['Hi {show(() => true, () => <u>u</u>)} end', 'Hi <u>u</u> end'],
  ['a<> b</> c', 'a b c'],
  ['\n  <b>a</b>\n  <i>b</i>\n', '<b>a</b><i>b</i>'],
];

/** Components that show their children as a label. */
const labels: [name: string, open: string, close: string, selector: string][] = [
  ['Text', '<Text>', '</Text>', '.mkt-text'],
  ['Title', '<Title>', '</Title>', '.mkt-title'],
  ['Button', '<Button>', '</Button>', '.mkt-button__label'],
  ['Badge', '<Badge>', '</Badge>', '.mkt-badge__content'],
  ['Kbd', '<Kbd>', '</Kbd>', '.mkt-kbd'],
  ['Chip', '<Chip value="a">', '</Chip>', '.mkt-chip__label'],
  ['Blockquote', '<Blockquote>', '</Blockquote>', '.mkt-blockquote__body'],
];

const wrappers: [name: string, open: string, close: string, selector: string][] = [
  ['fragment', '<p><>', '</></p>', 'p'],
  ['Box', '<Box>', '</Box>', '.mkt-box'],
  ['Group', '<Group>', '</Group>', '.mkt-group'],
  ['Card', '<Card>', '</Card>', '.mkt-card__body'],
  ['ErrorBoundary', '<p><ErrorBoundary fallback={() => <s />}>', '</ErrorBoundary></p>', 'p'],
  ['Alert', '<Alert>', '</Alert>', '.mkt-alert__message'],
  ['Overlay', '<Overlay>', '</Overlay>', '.mkt-overlay__content'],
  ['Form', '<Form>', '</Form>', 'form'],
];

it.each([...wrappers, ...labels])('%s keeps the spaces between its children', async (_, open, close, selector) => {
  for (const [jsx, expected] of children) {
    // The siblings have to stay as well.
    const App = compileApp(`<main><u>1</u>${open}${jsx}${close}<u>2</u></main>`, scope);
    const client = mountClient(App);
    const hydrated = await mountHydrated(App);
    for (const { container } of [client, hydrated]) {
      const el = container.querySelector(selector)!;
      expect(content(html(el)), jsx).toBe(expected);
      expect(container.firstElementChild!.querySelectorAll(':scope > u'), jsx).toHaveLength(2);
    }
    client.dispose();
    hydrated.dispose();
  }
});

it.each([
  ['ChipGroup', '<ChipGroup><Chip value="a">a</Chip> <Chip value="b">b</Chip></ChipGroup>', '.mkt-chip', 2],
  ['List', '<List><ListItem>a</ListItem> <ListItem>b</ListItem></List>', 'li', 2],
  ['AvatarGroup', '<AvatarGroup><Avatar name="A" /> <Avatar name="B" /></AvatarGroup>', '.mkt-avatar', 2],
  ['ButtonGroup', '<ButtonGroup><Button>a</Button> <Button>b</Button></ButtonGroup>', 'button', 2],
])('%s takes children on one line', async (_, jsx, selector, count) => {
  const App = compileApp(jsx, scope);
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  expect(client.container.querySelectorAll(selector)).toHaveLength(count);
  expect(hydrated.container.querySelectorAll(selector)).toHaveLength(count);
  client.dispose();
  hydrated.dispose();
});

it.each(labels)('%s follows signals in its children', async (_, open, close, selector) => {
  const [who, setWho] = signal<string | null>('Ann');
  let clicks = 0;
  const extra = { who, hit: () => clicks++ };
  for (const [jsx, before, after] of [
    ['{who()}', 'Ann', 'Bob'],
    ['Hi {who()}!', 'Hi Ann!', 'Hi Bob!'],
    ['<b onClick={hit}>b</b> {who()}', '<b>b</b> Ann', '<b>b</b> Bob'],
    ['<><b onClick={hit}>b</b> {who()}</>', '<b>b</b> Ann', '<b>b</b> Bob'],
    ['{who() === "Ann" ? "text" : <b onClick={hit}>b</b>}', 'text', '<b>b</b>'],
    ['{who() === "Ann" ? <b onClick={hit}>b</b> : null}', '<b>b</b>', ''],
  ] as const) {
    const App = compileApp(`<main>${open}${jsx}${close}<u>2</u></main>`, { ...scope, ...extra });
    for (const mount of [mountClient, mountHydrated]) {
      setWho('Ann');
      const { container, dispose } = await mount(App);
      document.body.append(container);
      for (const expected of [before, after, before]) {
        expect(content(html(container.querySelector(selector)!)), jsx).toBe(expected);
        const b = container.querySelector('b');
        clicks = 0;
        b?.click();
        expect(clicks, jsx).toBe(b ? 1 : 0);
        setWho(who() === 'Ann' ? 'Bob' : 'Ann');
        flushSync();
      }
      expect(container.querySelectorAll('main > u')).toHaveLength(1);
      dispose();
      container.remove();
    }
  }
});

it.each(labels)('%s replaces server text that differs', async (_, open, close, selector) => {
  let rendered = 0;
  const App = compileApp(`<main>${open}{text()}${close}</main>`, {
    ...scope, text: () => (rendered++ ? 'client' : 'the server'),
  });
  const { container, serverHtml, dispose } = await mountHydrated(App);
  expect(serverHtml).toContain('the server');
  expect(container.querySelector(selector)!.textContent).toBe('client');
  dispose();
});
