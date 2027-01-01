/**
 * UI components reuse the server's nodes when they hydrate. Checks that each
 * one ends up with exactly the elements a client render has: icons are built
 * by hand and are easily added next to their server copy, and a component that
 * takes the wrong node can remove its neighbours.
 */
import { expect, it } from 'vitest';
import * as ui from '@mikata/ui';
import { createIcon, Star } from '@mikata/icons';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated } from './compile-app';

const noop = () => {};
const scope = { ...ui, createIcon, Star, noop, day: new Date(2026, 4, 15) };

/** Tags and text only: attributes such as generated ids differ by design. */
function outline(node: Element): string {
  return [...node.childNodes].map((child) => {
    if (child.nodeType === 3) return (child as Text).data;
    if (child.nodeType !== 1 || (child as Element).localName === 'style') return '';
    const el = child as Element;
    return el.localName === 'mkt-slot' ? outline(el) : `<${el.localName}>${outline(el)}</>`;
  }).join('');
}

async function expectSameTree(jsx: string, extra: Record<string, unknown> = {}) {
  const App = compileApp(jsx, { ...scope, ...extra });
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  expect(outline(hydrated.container)).toBe(outline(client.container));
  return { client, hydrated };
}

const icon = '{createIcon(Star)}';
it.each([
  ['ActionIcon', `<ActionIcon aria-label="s">${icon}</ActionIcon>`],
  ['loading ActionIcon', `<ActionIcon aria-label="s" loading>${icon}</ActionIcon>`],
  ['CloseButton', '<CloseButton />'],
  ['ThemeIcon', `<ThemeIcon>${icon}</ThemeIcon>`],
  ['Anchor', `<Anchor href="#">${icon}</Anchor>`],
  ['Indicator', `<Indicator>${icon}</Indicator>`],
  ['disabled Indicator', `<Indicator disabled>${icon}</Indicator>`],
  ['Tooltip', `<Tooltip label="x">${icon}</Tooltip>`],
  ['HoverCard', `<HoverCard target={createIcon(Star)}><p>c</p></HoverCard>`],
  ['Popover', `<Popover target={createIcon(Star)}>${icon}</Popover>`],
  ['AspectRatio', `<AspectRatio>${icon}</AspectRatio>`],
  ['Overlay', `<Overlay>${icon}</Overlay>`],
  ['Collapse', `<Collapse in>${icon}</Collapse>`],
  ['Code', `<Code>${icon}</Code>`],
  ['Mark', `<Mark>${icon}</Mark>`],
  ['Alert', `<Alert title="t">${icon}</Alert>`],
  ['Fieldset', `<Fieldset legend={createIcon(Star)}><p>b</p></Fieldset>`],
  ['ColorSwatch', `<ColorSwatch color="red">${icon}</ColorSwatch>`],
  ['Dropzone', `<Dropzone onDrop={noop}>${icon}</Dropzone>`],
])('%s does not repeat an icon child', async (_, jsx) => {
  const { client, hydrated } = await expectSameTree(jsx);
  client.dispose();
  hydrated.dispose();
});

it.each([
  ['Calendar', '<Calendar date={day} />'],
  ['DatePicker', '<DatePicker date={day} />'],
  ['MonthPicker', '<MonthPicker value={day} />'],
  ['YearPicker', '<YearPicker value={day} />'],
])('%s adopts its header buttons', async (_, jsx) => {
  const { client, hydrated } = await expectSameTree(jsx);
  const header = hydrated.container.querySelector('.mkt-calendar__header')!;
  expect(header.children).toHaveLength(3);
  const label = header.children[1]!;
  const before = label.textContent;
  (header.children[2] as HTMLButtonElement).click();
  flushSync();
  expect(label.textContent).not.toBe(before);
  client.dispose();
  hydrated.dispose();
});

it('FileButton stays in the page and opens the file dialog', async () => {
  const { client, hydrated } = await expectSameTree(
    '<div><b>x</b><FileButton onChange={noop}>{(open) => <Button onClick={open}>Up</Button>}</FileButton><i>y</i></div>',
  );
  const input = hydrated.container.querySelector('input')!;
  let opened = 0;
  input.click = () => { opened++; };
  hydrated.container.querySelector('button')!.click();
  expect(opened).toBe(1);
  client.dispose();
  hydrated.dispose();
});

// A call makes the compiler pass the prop lazily. For JSX written straight into
// the prop, see hydrated-jsx-props.test.ts.
it('AppShell keeps its sections, with working content', async () => {
  let clicks = 0;
  const { client, hydrated } = await expectSameTree(
    `<AppShell
      header={section(<button onClick={click}>H</button>)} navbar={section(<><i>N</i><b>M</b></>)}
      aside={section(<Text>A</Text>)} footer={section(<p>F</p>)}
    ><p>Main</p></AppShell>`,
    { click: () => clicks++, section: (children: Node) => ({ children }) },
  );
  document.body.append(hydrated.container);
  hydrated.container.querySelector<HTMLButtonElement>('header button')!.click();
  expect(clicks).toBe(1);
  hydrated.container.remove();
  client.dispose();
  hydrated.dispose();
});

it('RingProgress keeps one label and updates its ring', async () => {
  const [value, setValue] = signal(20);
  const { client, hydrated } = await expectSameTree('<RingProgress value={value()} label="L" />', { value });
  const dash = () => hydrated.container.querySelectorAll('circle')[1]!.getAttribute('stroke-dasharray');
  const before = dash();
  setValue(80);
  flushSync();
  expect(dash()).not.toBe(before);
  expect(outline(hydrated.container)).toBe(outline(client.container));
  client.dispose();
  hydrated.dispose();
});
