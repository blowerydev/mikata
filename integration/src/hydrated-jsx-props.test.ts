/**
 * JSX written into a component prop is built before the component runs, so it
 * cannot claim server nodes by position. Checks that it still ends up where a
 * client render puts it, with working events and updates.
 */
import { afterAll, expect, it, vi } from 'vitest';
import * as ui from '@mikata/ui';
import { Form } from '@mikata/kit/form';
import { flushSync, signal } from '@mikata/reactivity';
import { hydrate, show } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { compileApp, mountClient, mountHydrated } from './compile-app';

const noop = () => {};

// jsdom has no ResizeObserver.
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
afterAll(() => vi.unstubAllGlobals());

/** Tags and text only: attributes such as generated ids differ by design. */
function outline(node: Element): string {
  return [...node.childNodes].map((child) => {
    if (child.nodeType === 3) return (child as Text).data;
    if (child.nodeType !== 1 || (child as Element).localName === 'style') return '';
    const el = child as Element;
    return el.localName === 'mkt-slot' ? outline(el) : `<${el.localName}>${outline(el)}</>`;
  }).join('');
}

/**
 * `J!` in `jsx` is a `<b>` that counts its clicks and shows the count. Checks
 * that it works after hydration, and that nothing else is left over.
 */
async function check(jsx: string, helpers = ''): Promise<void> {
  const [count, setCount] = signal(0);
  const scope = { ...ui, Form, noop, show, count, hit: () => setCount(count() + 1) };
  const App = compileApp(jsx.replaceAll('J!', '<b class="j" onClick={hit}>n{count()}</b>'), scope, helpers);
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  /** Clicks each `J!` and returns whether that counted. */
  const clicks = (container: Element) =>
    [...container.querySelectorAll<HTMLElement>('.j')].map((node) => {
      const before = count();
      node.click();
      flushSync();
      return count() - before;
    });
  document.body.append(client.container, hydrated.container);
  try {
    expect(client.container.querySelector('.j')).not.toBeNull();
    expect(outline(hydrated.container)).toBe(outline(client.container));
    expect(clicks(hydrated.container)).toEqual(clicks(client.container));
    setCount(100);
    flushSync();
    expect(hydrated.container.querySelector('.j')!.textContent).toBe('n100');
    expect(outline(hydrated.container)).toBe(outline(client.container));
  } finally {
    client.container.remove();
    hydrated.container.remove();
    client.dispose();
    hydrated.dispose();
  }
}

it.each([
  '<Card header={J!}>c</Card>',
  '<Card header={J!} footer={J!}><p>c</p></Card>',
  '<Alert title={J!}>c</Alert>',
  '<Alert title={J!}><p>c</p></Alert>',
  '<TextInput label={J!} description={J!} error={J!} />',
  '<TextInput leftSection={J!} rightSection={J!} />',
  '<Input leftSection={J!} rightSection={J!} />',
  '<Select label={J!} data={["a"]} />',
  '<Textarea label={J!} />',
  '<PasswordInput label={J!} />',
  '<NumberInput label={J!} />',
  '<FileInput label={J!} />',
  '<Autocomplete label={J!} data={["a"]} />',
  '<MultiSelect label={J!} data={[]} />',
  '<TagsInput label={J!} />',
  '<DatePickerInput label={J!} />',
  '<Popover target={J!}><p>c</p></Popover>',
  '<HoverCard target={J!}><p>c</p></HoverCard>',
  '<Menu target={J!} items={[{ label: J!, icon: J! }, { type: "label", label: J! }]} />',
  '<Fieldset legend={J!}><p>c</p></Fieldset>',
  '<Button leftIcon={J!} rightIcon={J!}>c</Button>',
  '<Blockquote cite={J!} icon={J!}>c</Blockquote>',
  '<Checkbox label={J!} description={J!} error={J!} />',
  '<Switch label={J!} error={J!} />',
  '<CheckboxGroup label={J!} description={J!} error={J!} options={[]} />',
  '<RadioGroup name="r" label={J!} description={J!} error={J!} options={[]} />',
  '<EmptyState icon={J!} title={J!} description={J!} action={J!} />',
  '<Indicator label={J!}><p>c</p></Indicator>',
  '<NavLink label={J!} description={J!} icon={J!} />',
  '<Notification title={J!} icon={J!}>c</Notification>',
  '<RingProgress value={20} label={J!} />',
  '<Image fallback={J!} />',
  '<List icon={<i>x</i>}><ListItem>J!</ListItem></List>',
  '<List icon={() => J!}><ListItem>c</ListItem><ListItem>d</ListItem></List>',
  '<List icon={<i>x</i>}><ListItem icon={J!}>c</ListItem></List>',
  '<Table data={[]} columns={[]} emptyState={J!} />',
])('direct prop: %s', (jsx) => check(jsx));

it.each([
  '<AppShell header={{ height: 1, children: J! }} navbar={{ width: 1, children: J! }}><p>c</p></AppShell>',
  '<Tabs items={[{ value: "a", label: J!, content: J!, icon: J! }, { value: "b", label: "b", content: "b" }]} />',
  '<Tabs items={[{ value: "a", label: "a", content: () => J! }]} />',
  '<Accordion defaultValue="a" items={[{ value: "a", label: J!, content: J! }]} />',
  '<Accordion defaultValue="a" items={[{ value: "a", label: "a", content: () => J! }]} />',
  '<Breadcrumb items={[{ label: J! }, { label: "b" }]} />',
  '<Timeline items={[{ title: J!, bullet: J!, children: J! }, { title: "b" }]} />',
  '<Stepper active={0} steps={[{ label: J!, description: J!, icon: J!, children: J! }, { label: "b" }]} />',
  '<SegmentedControl data={[{ value: "a", label: J! }, { value: "b", label: "b" }]} />',
  '<Tree defaultExpanded={["a"]} data={[{ value: "a", label: J!, children: [{ value: "b", label: J! }] }]} />',
  '<CheckboxGroup options={[{ value: "a", label: J! }, { value: "b", label: "b" }]} />',
])('nested in an object or array: %s', (jsx) => check(jsx));

it.each([
  'Alert', 'Overlay', 'Code', 'Mark', 'Anchor', 'Badge', 'Button', 'Text', 'Title', 'Kbd', 'Card', 'Box',
  'Notification', 'Blockquote', 'UnstyledButton', 'ThemeIcon', 'ActionIcon', 'Indicator', 'AspectRatio',
  'Fieldset', 'Paper', 'Stack', 'ScrollArea', 'Spoiler', 'VisuallyHidden', 'Tooltip', 'Chip',
  'ChipGroup', 'AppShell',
])('children only: %s', (name) => check(`<${name}>J!</${name}>`));

it.each([
  '<ColorSwatch color="red">J!</ColorSwatch>',
  '<Collapse in>J!</Collapse>',
  '<Dropzone onDrop={noop}>J!</Dropzone>',
  '<Code block>J!</Code>',
  '<NavLink label="l" defaultOpened><NavLink label={J!} /><NavLink label="m" /></NavLink>',
  '<Skeleton visible={false}>J!</Skeleton>',
  '<BackgroundImage src="a.png">J!</BackgroundImage>',
  '<List><ListItem>J!</ListItem></List>',
  '<Alert title="t">J!</Alert>',
])('children only: %s', (jsx) => check(jsx));

it.each([
  ['a component', '<Card header={<Badge>J!</Badge>}><p>c</p></Card>'],
  ['a component inside a component', '<Stack><Card header={<Badge>J!</Badge>}><p>c</p></Card><p>d</p></Stack>'],
  ['a component child', '<ColorSwatch color="red"><Badge>J!</Badge></ColorSwatch>'],
  ['a fragment', '<Card header={<><i>x</i>J!</>}><p>c</p></Card>'],
  ['a condition', '<Card header={count() >= 0 ? J! : <i>x</i>}><p>c</p></Card>'],
  ['a logical expression', '<Card header={count() >= 0 && J!}><p>c</p></Card>'],
  ['an argument', '<Card header={((x) => x)(J!)}><p>c</p></Card>'],
  ['siblings', '<div><b>a</b><Card header={J!}><p>c</p></Card><i>z</i></div>'],
  ['an attribute with a dash', '<Card data-x={1} header={J!}><p>c</p></Card>'],
  ['a spread', '<Card {...{ header: J! }}><p>c</p></Card>'],
  ['a prop inside a prop', '<Card header={<Alert title={J!}>a</Alert>}><p>c</p></Card>'],
])('JSX prop holding %s', (_, jsx) => check(jsx));

/** Components written by an app, compiled with it. `body` is the function's body. */
it.each([
  ['in place', 'return <section><h1>{props.title}</h1><p>c</p></section>'],
  ['before its root', 'const title = props.title; return <section><h1>{title}</h1><p>c</p></section>'],
  ['in a condition first', 'return <section>{props.title && <h1>{props.title}</h1>}<p>c</p></section>'],
  ['between siblings', 'return <section><b>a</b>{props.title}<button>c</button></section>'],
  ['after a sibling, read first', 'const t = props.title; return <section><button>c</button>{t}</section>'],
  ['first in another component', 'return <Stack>{props.title}<button>c</button></Stack>'],
  ['last in another component', 'return <Stack><button>c</button>{props.title}</Stack>'],
  ['as the only child of another component', 'return <Stack>{props.title}</Stack>'],
  ['first in a fragment', 'return <>{props.title}<button>c</button></>'],
  ['last in a fragment', 'return <><button>c</button>{props.title}</>'],
  ['as its root', 'return props.title'],
  ['in show()', 'return <section>{show(() => count() >= 0, () => props.title)}<p>c</p></section>'],
  ['in a wrapper in show()', 'return <section>{show(() => props.title, (t) => <h1>{t}</h1>)}<p>c</p></section>'],
  ['in a kit form', 'return <Form>{props.title}</Form>'],
  ['among siblings in a kit form', 'return <Form>{props.title}<button>c</button></Form>'],
  ['as another prop', 'return <Card header={props.title}><p>c</p></Card>'],
])('app component uses the prop %s', async (_, body) => {
  const panel = `function Panel(props) { ${body} }`;
  await check('<main><Panel title={J!} /><footer>f</footer></main>', panel);
  await check('<main><Panel title={<><i>x</i>J!</>} /><footer>f</footer></main>', panel);
});

it.each([
  ['CheckboxGroup', '<CheckboxGroup options={[{ value: "a", label: "a" }]} onChange={change} />', ['a']],
  ['RadioGroup', '<RadioGroup name="r" options={[{ value: "a", label: "a" }]} onChange={change} />', 'a'],
])('%s options work after hydration', async (_, jsx, expected) => {
  const change = vi.fn();
  const App = compileApp(jsx, { ...ui, change });
  const hydrated = await mountHydrated(App);
  document.body.append(hydrated.container);
  hydrated.container.querySelector('input')!.click();
  expect(change).toHaveBeenCalledWith(expected);
  hydrated.container.remove();
  hydrated.dispose();
});

it('adopts component children, and rebuilds only the prop', async () => {
  const App = compileApp('<Card header={<b>h</b>}><p>c</p></Card>', { ...ui });
  const { html } = await renderToString(App);
  const container = document.createElement('div');
  container.innerHTML = html;
  const [paragraph, card] = [container.querySelector('p'), container.firstChild];
  const dispose = hydrate(App, container);
  expect(container.querySelector('p')).toBe(paragraph);
  expect(container.firstChild).toBe(card);
  dispose();
});

it('swaps a conditional prop after hydration', async () => {
  const [on, setOn] = signal(true);
  const App = compileApp(
    '<main><Panel title={on() ? <b>yes</b> : <i>no</i>} /><p>c</p></main>', { on },
    'function Panel(props) { return <section>{props.title}<u>u</u></section>; }',
  );
  const hydrated = await mountHydrated(App);
  expect(outline(hydrated.container)).toBe('<main><section><b>yes</><u>u</></><p>c</></>');
  setOn(false);
  flushSync();
  expect(outline(hydrated.container)).toBe('<main><section><i>no</><u>u</></><p>c</></>');
  hydrated.dispose();
});

it('does not leave a prop the component ignores in the page', async () => {
  const App = compileApp('<Stack><Panel title={<Badge>x</Badge>} /></Stack>', { ...ui },
    'function Panel() { return <p>c</p>; }');
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  expect(outline(client.container)).toBe('<div><p>c</></>');
  expect(outline(hydrated.container)).toBe('<div><p>c</></>');
  client.dispose();
  hydrated.dispose();
});

it('attaches events to an element that follows text', async () => {
  await check('<Panel><i>a</i>text J!</Panel>',
    'function Panel(props) { return <section>{props.children}</section>; }');
  await check('<>text J!</>');
});
