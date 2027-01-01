/** Children of components whose data has changed between the server's render and hydration show what the client renders. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import {
  Accordion, ActionIcon, Alert, Anchor, Button, Card, Code, Dropzone, Fieldset, Group, Indicator, List, Popover, Stack,
  Skeleton, Tabs, Text, ThemeProvider, Timeline, Tooltip, UnstyledButton,
} from '@mikata/ui';
import { Form } from '@mikata/kit/form';
import { onCleanup, signal } from '@mikata/reactivity';
import { compileApp, mountClient, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => {
  vi.restoreAllMocks();
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-(slot|fragment)[^>]*>/g, '')
  .replace(/ (id|for|aria-\w+|data-mkt-\w+)="[^"]*"/g, '')
  .replace(/ class=""/g, '')
  // Hydration may set attributes in another order.
  .replace(/<([\w-]+)((?: [\w-]+="[^"]*")+)>/g, (_, tag, attributes) =>
    `<${tag} ${attributes.match(/[\w-]+="[^"]*"/g).sort().join(' ')}>`);

const upTo = (length: number) => Array.from({ length }, (_, i) => i + 1);

const components = {
  Accordion, ActionIcon, Alert, Anchor, Button, Card, Code, Dropzone, Fieldset, Form, Group, Indicator, List, Popover,
  Skeleton, Stack, Tabs, Text, ThemeProvider, Timeline, Tooltip, UnstyledButton,
};

const helpers = `
  function Wrapped(props) { return <section>{props.children}</section>; }
  function Passed(props) { return <Stack><i>p</i>{props.children}</Stack>; }
  function Toggle() { return show(() => n() % 2, () => <u onClick={hit}>{n()}</u>); }
`;

const u = '<u onClick={hit}>{n()}</u>';

const contents: string[] = [
  `{n() % 2 ? ${u} : <s onClick={hit}>{n()}</s>}`,
  `{n() % 2 ? <u>in</u> : <u>out</u>}`,
  `{n() % 2 ? "x" : ${u}}`,
  `{n() % 2 ? "xy" : "x"}`,
  '{n()}',
  `{n() % 2 === 1 && ${u}}`,
  `{n() % 2 === 1 && <>a${u}<s>s</s></>}`,
  `{n() % 2 && ${u}}`,
  '{upTo(n()).map((x) => <u onClick={hit}>{x}</u>)}',
  '{upTo(n()).map((x) => [x, <u onClick={hit}>{x}</u>])}',
  '{upTo(n()).map((x) => <Button class="hit" onClick={hit}>{x}</Button>)}',
  '{n() % 2 === 1 && <Button class="hit" onClick={hit}>b</Button>}',
  '{n() % 2 ? <Button class="hit" onClick={hit}>b</Button> : <Anchor>a</Anchor>}',
  '{n() % 2 === 1 && <Button class="hit" onClick={hit}>b</Button>}<Button class="hit" onClick={hit}>c</Button>',
  '{n() % 2 === 1 && <Group><b>1</b></Group>}<Stack><i>1</i><i>2</i></Stack>',
  '{n() % 2 === 1 && <Card header="h">c</Card>}<Stack><i>1</i><i>2</i></Stack>',
  '{n() % 2 ? <Card header="h">c</Card> : <Stack><i>1</i><i>2</i></Stack>}',
  `{show(() => n() % 2, () => ${u})}{n() % 2 === 0 && <s>s</s>}`,
  `{each(() => upTo(n()), (x) => <u onClick={hit}>{x}</u>)}{n() > 1 && ${u}}`,
  '<Toggle />{n() > 1 ? <Toggle /> : null}',
  `<Stack>{n() % 2 ? ${u} : <s>s</s>}</Stack>`,
];

const places: [open: string, close: string][] = [
  ['<Stack>', '</Stack>'],
  ['<Stack><u onClick={hit}>1</u>', '</Stack>'],
  ['<Stack>', '<u onClick={hit}>z</u></Stack>'],
  ['<Stack><i>i</i>', '<b>b</b></Stack>'],
  ['<Stack>s ', ' e</Stack>'],
  ['<Card header="h" footer={<b>f</b>}><i>i</i>', '<b>b</b></Card>'],
  ['<Fieldset legend="l">', '<b>b</b></Fieldset>'],
  ['<Indicator label="1">', '</Indicator>'],
  ['<Popover opened withArrow target={<b>t</b>}><i>i</i>', '<b>b</b></Popover>'],
  ['<ThemeProvider><i>i</i>', '<b>b</b></ThemeProvider>'],
  ['<Tooltip label="l">', '</Tooltip>'],
  ['<List><List.Item>', '<b>b</b></List.Item></List>'],
  ['<Form action="/a" method="delete"><i>i</i>', '<b>b</b></Form>'],
  ['<Passed>', '<b>b</b></Passed>'],
  ['<Wrapped><i>i</i>', '<b>b</b></Wrapped>'],
  ['<div>', '<b>b</b></div>'],
  ['<Text><i>i</i>', '<b>b</b></Text>'],
  ['<Button><i>i</i>', '<b>b</b></Button>'],
  ['<ActionIcon>', '</ActionIcon>'],
  ['<Anchor>', '</Anchor>'],
  ['<UnstyledButton>', '<b>b</b></UnstyledButton>'],
  ['<Code>', '</Code>'],
];

/** Hydrate `jsx` for each pair of values of `n()`, and compare the page with a client render. */
async function check(jsx: string): Promise<void> {
  for (const server of [0, 1, 2]) {
    for (const first of [0, 1, 2]) {
      const [n, setN] = signal(server);
      let hits = 0;
      const scope = { ...runtime, ...components, n, upTo, hit: () => { hits++; } };
      const App = compileApp(`<main>${jsx}<p>p</p></main>`, scope, helpers);
      const container = document.createElement('div');
      container.innerHTML = (await renderToString(App)).html;
      setN(first);
      const client = mountClient(App);
      mounted.push(client, { container, dispose: runtime.hydrate(App, container) });
      const message = `${server} on the server, ${first} on the client`;
      expect(visible(container), message).toBe(visible(client.container));
      // The same clicks do the same.
      const counts = [client.container, container].map((root) => {
        hits = 0;
        for (const target of root.querySelectorAll<HTMLElement>('u, .hit')) target.click();
        return hits;
      });
      expect(counts[1], message).toBe(counts[0]);
    }
    // Let Vitest report its progress.
    await new Promise((resolve) => setTimeout(resolve));
  }
}

for (const [open, close] of places) {
  it.each(contents)(`${open}%s${close}`, (content) => check(open + content + close));
}

it.each([
  `<Tabs items={[{ value: "a", label: "A", content: () => n() % 2 ? ${u} : <s>s</s> }]} />`,
  `<Accordion items={[{ value: "a", label: "A", content: () => n() % 2 ? ${u} : <s>s</s> }]} />`,
  `<Timeline items={[{ title: "A", children: () => n() % 2 ? ${u} : <s>s</s> }, { title: "B", children: "b" }]} />`,
  `<Alert icon={() => n() % 2 ? <i>1</i> : <b>2</b>}>{n() % 2 ? ${u} : <s>s</s>}</Alert>`,
  `<Dropzone onDrop={hit}>{n() % 2 === 1 && ${u}}</Dropzone>`,
  '<List icon={<i>i</i>}><li>{n()}</li>{n() % 2 ? <li>a</li> : null}<li>z</li></List>',
  '<List icon={<i>i</i>}>{upTo(n()).map((x) => <List.Item>{x}</List.Item>)}</List>',
])('%s', check);

it('does not show the children of a skeleton next to it', async () => {
  const App = compileApp('<Group><Skeleton><Button>b</Button></Skeleton></Group>', components);
  const client = mountClient(App);
  mounted.push(client);
  expect(client.container.querySelector('.mkt-skeleton')).not.toBeNull();
  expect(client.container.querySelector('button')).toBeNull();
  expect((await renderToString(App)).html).not.toContain('<button');
});

it('keeps the elements that both have', async () => {
  const [n, setN] = signal(0);
  const App = compileApp(
    '<Stack><input />{n() ? <u>1</u> : <s>2</s>}<Stack><input /></Stack>{n() ? <Button>b</Button> : null}<Anchor>a</Anchor></Stack>',
    { ...components, n },
  );
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  const before = [...container.querySelectorAll('input, a, .mkt-stack')];
  setN(1);
  mounted.push({ container, dispose: runtime.hydrate(App, container) });
  expect([...container.querySelectorAll('input, a, .mkt-stack')]).toEqual(before);
  expect(before.every((element) => container.contains(element))).toBe(true);
  // Only about the two that differ, and no component had to be created again.
  expect(console.warn).toHaveBeenCalledOnce();
  expect(vi.mocked(console.warn).mock.calls[0]![0]).toContain('the server rendered <s>, <div.mkt-stack>, and the client <u>')
});

it('renders a component again that took the root of another one, and disposes the first try', async () => {
  const [n, setN] = signal(0);
  let active = 0;
  const Tracked = (props: { children?: Node }) => {
    active++;
    onCleanup(() => { active--; });
    return Card(props);
  };
  const App = compileApp(
    '<Stack>{n() ? <Tracked>c</Tracked> : <Group><i>1</i><i>2</i></Group>}<b>b</b></Stack>',
    { ...components, Tracked, n },
  );
  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  setN(1);
  active = 0;
  const dispose = runtime.hydrate(App, container);
  mounted.push({ container, dispose });
  expect(container.querySelector('.mkt-stack')!.textContent).toBe('cb');
  expect(active).toBe(1);
  expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('<Tracked> does not match'));
});

// Last, since it registers event delegation on the document of the server.
it('verifies on the server that components hydrate', async () => {
  const App = compileApp('<Stack><Card header="h">c</Card>{n() ? <Button>b</Button> : null}</Stack>', { ...components, n: () => 1 });
  await renderToString(App, { verifyHydration: true });
  expect(console.warn).not.toHaveBeenCalled();
});
