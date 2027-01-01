/** Components that build their content from data work after hydration like they do on the client. */
import { afterEach, describe, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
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
});
