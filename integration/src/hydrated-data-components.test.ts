/** Components that build their content from data work after hydration like they do on the client. */
import { afterEach, describe, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { hydrate } from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import * as ui from '@mikata/ui';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
  document.body.textContent = '';
});

describe.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', (_, mount) => {
  async function open(jsx: string, scope: Record<string, unknown>): Promise<HTMLElement> {
    const page = await mount(compileApp(jsx, { ...runtime, ...ui, ...scope }));
    mounted.push(page);
    document.body.append(page.container);
    return page.container;
  }

  it('Table sorts, selects, updates and runs the handlers in its cells', async () => {
    const log: unknown[] = [];
    const [rows, setRows] = signal([{ id: 'a', name: 'Bo' }, { id: 'b', name: 'Al' }]);
    const root = await open('<Table data={rows()} columns={columns} selectable onSelectionChange={selected} onRowClick={clicked} />', {
      rows,
      columns: [
        { key: 'name', title: 'Name', sortable: true },
        {
          key: 'x', title: 'X',
          render: (row: { id: string }) => ui.Button({ children: row.id, onClick: () => log.push(['cell', row.id]) }),
        },
      ],
      selected: (keys: unknown) => log.push(['selected', keys]),
      clicked: (row: { id: string }) => log.push(['row', row.id]),
    });
    const names = () => [...root.querySelectorAll('tbody tr')].map((tr) => tr.children[1]!.textContent);
    expect(root.querySelectorAll('table')).toHaveLength(1);
    expect(names()).toEqual(['Bo', 'Al']);
    root.querySelector<HTMLElement>('.mkt-table__sort-btn')!.click();
    flushSync();
    expect(names()).toEqual(['Al', 'Bo']);
    root.querySelector<HTMLElement>('tbody button')!.click();
    root.querySelector<HTMLElement>('tbody td:nth-child(2)')!.click();
    root.querySelector<HTMLElement>('thead input')!.click();
    flushSync();
    expect(log).toEqual([['cell', 'b'], ['row', 'b'], ['selected', ['b', 'a']]]);
    root.querySelector<HTMLElement>('tbody input')!.click();
    flushSync();
    expect(log.at(-1)).toEqual(['selected', ['a']]);
    setRows([{ id: 'c', name: 'Cy' }]);
    flushSync();
    expect(names()).toEqual(['Cy']);
  });

  it.each(['DatePickerInput', 'MonthPickerInput', 'YearPickerInput'])('%s picks a date', async (name) => {
    const picked: unknown[] = [];
    const root = await open(`<${name} label="Date" onChange={pick} />`, { pick: (date: unknown) => picked.push(date) });
    root.querySelector<HTMLElement>('.mkt-picker-input__trigger')!.click();
    flushSync();
    const dropdown = root.querySelector<HTMLElement>('.mkt-picker-input__dropdown')!;
    expect(dropdown.hidden).toBe(false);
    expect(dropdown.children).toHaveLength(1);
    const cells = [...dropdown.querySelectorAll<HTMLButtonElement>('[role="gridcell"] button, button[role="gridcell"], [role="grid"] button')];
    expect(cells.length).toBeGreaterThan(5);
    cells[5]!.click();
    flushSync();
    expect(picked).toHaveLength(1);
  });

  it('Tree opens, selects and shows its labels', async () => {
    const selected: string[] = [];
    const root = await open('<Tree data={data} defaultExpanded={["a"]} onSelect={select} />', {
      data: [
        { value: 'a', label: 'A', children: [{ value: 'b', label: 'B', children: [{ value: 'c', label: 'C' }] }] },
        { value: 'd', label: 'D' },
      ],
      select: (value: string) => selected.push(value),
    });
    const labels = [...root.querySelectorAll<HTMLElement>('.mkt-tree__node-label')];
    const groups = [...root.querySelectorAll<HTMLElement>('.mkt-tree__node-children')];
    expect(labels.map((label) => label.textContent)).toEqual(['A', 'B', 'C', 'D']);
    expect(groups.map((group) => group.style.display)).toEqual(['', 'none', 'none', 'none']);
    labels[1]!.click();
    expect(groups[1]!.style.display).toBe('');
    expect(labels[1]!.parentElement!.getAttribute('aria-expanded')).toBe('true');
    labels[0]!.click();
    expect(groups[0]!.style.display).toBe('none');
    expect(selected).toEqual(['b', 'a']);
  });

  it('Breadcrumb, SegmentedControl, Rating and Pagination call their handlers', async () => {
    const log: unknown[] = [];
    const note = (name: string) => (value?: unknown) => log.push([name, value]);
    const root = await open(
      `<main>
        <Breadcrumb items={crumbs} />
        <SegmentedControl data={['x', { value: 'y', label: 'Y' }]} defaultValue="x" onChange={segment} />
        <Rating defaultValue={2} onChange={rate} />
        <Pagination total={5} defaultValue={2} onChange={page} />
      </main>`,
      {
        crumbs: [{ label: 'Home', onClick: note('crumb') }, { label: 'Docs', href: '/docs' }, { label: 'Here' }],
        segment: note('segment'), rate: note('rate'), page: note('page'),
      },
    );
    expect(root.querySelector('.mkt-breadcrumb')!.textContent).toBe('Home/Docs/Here');
    root.querySelector<HTMLElement>('.mkt-breadcrumb a')!.click();
    const radios = root.querySelectorAll<HTMLInputElement>('.mkt-segmented-control input');
    expect([...radios].map((radio) => radio.checked)).toEqual([true, false]);
    radios[1]!.click();
    expect(root.querySelectorAll<HTMLElement>('.mkt-segmented-control label')[1]!.dataset.active).toBe('');
    root.querySelectorAll<HTMLInputElement>('.mkt-rating input')[3]!.click();
    expect([...root.querySelectorAll<HTMLElement>('.mkt-rating__symbol-body--fill')].map((el) => el.style.width))
      .toEqual(['100%', '100%', '100%', '100%', '0%']);
    root.querySelector<HTMLElement>('[data-action="next"]')!.click();
    root.querySelector<HTMLElement>('[data-page="5"]')!.click();
    expect(log).toEqual([['crumb', undefined], ['segment', 'y'], ['rate', 4], ['page', 3], ['page', 5]]);
  });

  it('Highlight follows its text and terms', async () => {
    const [text, setText] = signal('one two one');
    const [term, setTerm] = signal('one');
    const root = await open('<Highlight highlight={term()}>{text()}</Highlight>', { text, term });
    const marks = () => [...root.querySelectorAll('mark')].map((mark) => mark.textContent);
    expect(root.textContent).toBe('one two one');
    expect(marks()).toEqual(['one', 'one']);
    setTerm('TWO');
    flushSync();
    expect(marks()).toEqual(['two']);
    setText('two (two)');
    flushSync();
    expect(root.textContent).toBe('two (two)');
    expect(marks()).toEqual(['two', 'two']);
  });

  it('FileInput clears its file with one button', async () => {
    const changes: unknown[] = [];
    const root = await open('<FileInput clearable value={file} onChange={change} />', {
      file: new File(['x'], 'a.txt'), change: (value: unknown) => changes.push(value),
    });
    expect(root.querySelectorAll('.mkt-file-input__clear')).toHaveLength(1);
    root.querySelector<HTMLElement>('.mkt-file-input__clear')!.click();
    expect(root.querySelectorAll('.mkt-file-input__clear')).toHaveLength(0);
    expect(changes).toEqual([null]);
  });

  it.each([
    ['in the prop', `{{ size: 36, children: <Stack><button onClick={hit}>H</button></Stack> }}`],
    ['by a function', `{section()}`],
  ])('AppShell shows sections built %s', async (_, header) => {
    let hits = 0;
    const App = compileApp(
      `<AppShell header=${header} navbar={{ size: 1, children: 'N' }}><p>M</p></AppShell>`,
      { ...ui, hit: () => hits++ },
      'const section = () => ({ size: 36, children: <Stack><button onClick={hit}>H</button></Stack> });',
    );
    const page = await mount(App);
    mounted.push(page);
    document.body.append(page.container);
    expect(page.container.textContent).toBe('HNM');
    expect(page.container.querySelectorAll('header, aside, main')).toHaveLength(3);
    page.container.querySelector('button')!.click();
    expect(hits).toBe(1);
  });
});

it.each([
  ['Breadcrumb', '<Breadcrumb items={[{ label: "a", href: "/" }, { label: "b" }]} />'],
  ['SegmentedControl', '<SegmentedControl data={["x", "y"]} />'],
  ['Tree', '<Tree data={[{ value: "a", label: "A", children: [{ value: "b", label: "B" }] }]} />'],
  ['Rating', '<Rating fractions={2} />'],
  ['Highlight', '<Highlight highlight="b">a b c</Highlight>'],
  // These add elements after their children, and tell hydration how many.
  ['ActionIcon', '<ActionIcon aria-label="a"><b>x</b><i>y</i></ActionIcon>'],
  ['Indicator', '<Indicator><b>x</b><span>y</span></Indicator>'],
  ['Popover', '<Popover target={<u>t</u>} opened><b>x</b></Popover>'],
  ['Popover with a target like its dropdown', '<Popover target={<div>t</div>} opened><b>x</b></Popover>'],
])('%s keeps every element of the server', async (_, jsx) => {
  const App = compileApp(jsx, ui);
  const { html } = await renderToString(App);
  const container = document.createElement('div');
  container.innerHTML = html;
  // What is passed in a prop is built before its place is known, so it replaces the copy.
  const own = () => [...container.querySelectorAll('*')].filter((el) => !el.matches('svg, svg *, u, .mkt-popover > :first-child'));
  const before = own();
  const dispose = hydrate(App, container);
  mounted.push({ container, dispose });
  expect(own()).toEqual(before);
  own().forEach((el, i) => expect(el === before[i]).toBe(true));
});

it.each([
  ['SegmentedControl', '<SegmentedControl data={["x", "y"]} defaultValue={value()} />', '[data-active]', ['x', 'y']],
  ['Pagination', '<Pagination total={5} defaultValue={value() === "x" ? 1 : 4} />', '[aria-current]', ['1', '4']],
])('%s shows the value of the client when the server had another', async (_, jsx, selector, [first, second]) => {
  const [value, setValue] = signal('x');
  const App = compileApp(jsx, { ...ui, value });
  const { html } = await renderToString(App);
  const container = document.createElement('div');
  container.innerHTML = html;
  expect(container.querySelector(selector)!.textContent).toBe(first);
  setValue('y');
  mounted.push({ container, dispose: hydrate(App, container) });
  expect([...container.querySelectorAll(selector)].map((el) => el.textContent)).toEqual([second]);
});
