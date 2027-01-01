import { getCurrentScope, onCleanup, renderEffect, signal } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { SortDirection, TableColumn, TableProps } from './Table.types';
import { useProps } from '../../theme/component-defaults';
import './Table.css';

function defaultCompare(aVal: unknown, bVal: unknown): number {
  if (aVal === bVal) return 0;
  if (aVal == null) return 1;
  if (bVal == null) return -1;
  if (typeof aVal === 'number' && typeof bVal === 'number') return aVal - bVal;
  return String(aVal).localeCompare(String(bVal), undefined, { numeric: true });
}

export function Table<T extends Record<string, any>>(userProps: TableProps<T>): HTMLElement {
  const props = useProps<TableProps<T>>('Table', userProps);

  const [internalSortBy, setInternalSortBy] = signal<string | null>(props.sortBy ?? null);
  const [internalSortDir, setInternalSortDir] = signal<SortDirection>(props.sortDirection ?? 'asc');
  const [internalSelected, setInternalSelected] = signal<(string | number)[]>(props.selectedKeys ?? []);

  const activeSortBy = () => (props.sortBy !== undefined ? props.sortBy : internalSortBy());
  const activeSortDir = () => (props.sortDirection !== undefined ? props.sortDirection : internalSortDir());
  const activeSelected = () => (props.selectedKeys !== undefined ? props.selectedKeys : internalSelected());

  const resolveKey = (row: T, index: number): string | number => {
    if (props.getRowKey) return props.getRowKey(row, index);
    if (row && (typeof row.id === 'string' || typeof row.id === 'number')) return row.id;
    return index;
  };

  const toggleSort = (col: TableColumn<T>) => {
    const curKey = activeSortBy();
    const curDir = activeSortDir();
    const nextDir: SortDirection = curKey === col.key && curDir === 'asc' ? 'desc' : 'asc';
    if (props.sortBy === undefined) setInternalSortBy(col.key);
    if (props.sortDirection === undefined) setInternalSortDir(nextDir);
    props.onSortChange?.(col.key, nextDir);
  };

  const updateSelection = (next: (string | number)[]) => {
    if (props.selectedKeys === undefined) setInternalSelected(next);
    props.onSelectionChange?.(next);
  };

  return adoptElement<HTMLElement>('div', (wrapper) => {
    renderEffect(() => {
      wrapper.className = mergeClasses(
        'mkt-table',
        props.withBorder && 'mkt-table--bordered',
        props.stickyHeader && 'mkt-table--sticky-header',
        props.class,
        props.classNames?.root,
      );
    });

    const existingTable = wrapper.querySelector('table');
    if (existingTable) {
      // Hydration fast-path: wire click/keyboard handlers onto adopted rows
      const onRowClick = props.onRowClick;
      if (onRowClick) {
        const data = props.data;
        const rows = existingTable.querySelectorAll<HTMLTableRowElement>('tbody > .mkt-table__tr');
        rows.forEach((tr, rowIndex) => {
          tr.dataset.clickable = '';
          tr.tabIndex = 0;
          tr.addEventListener('click', () => onRowClick(data[rowIndex], rowIndex));
          tr.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onRowClick(data[rowIndex], rowIndex);
            }
          });
        });
      }
      const empty = existingTable.querySelector('.mkt-table__empty');
      const emptyState = empty && props.emptyState;
      if (emptyState instanceof Node) empty!.replaceChildren(emptyState);
      assignRef(props.ref, wrapper);
      return;
    }

    const table = document.createElement('table');
    const captionEl = document.createElement('caption');
    captionEl.className = 'mkt-table__caption';
    const thead = document.createElement('thead');
    const tbody = document.createElement('tbody');
    table.appendChild(captionEl);
    table.appendChild(thead);
    table.appendChild(tbody);
    wrapper.appendChild(table);

    renderEffect(() => {
      table.className = mergeClasses(
        'mkt-table__table',
        props.striped && 'mkt-table--striped',
        props.highlightOnHover && 'mkt-table--hover',
        props.withColumnBorders && 'mkt-table--col-borders',
        props.classNames?.table,
      );
      table.dataset.size = props.size ?? 'md';
      thead.className = mergeClasses('mkt-table__thead', props.classNames?.thead);
      tbody.className = mergeClasses('mkt-table__tbody', props.classNames?.tbody);
    });

    renderEffect(() => {
      if (props.caption) {
        captionEl.textContent = props.caption;
        captionEl.hidden = false;
      } else {
        captionEl.textContent = '';
        captionEl.hidden = true;
      }
    });

    let currentRows: T[] = [];
    let currentAllKeys: (string | number)[] = [];

    // Delegated table listeners (registered once outside renderEffect to avoid per-row churn)
    const handleTableClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const sortBtn = target.closest<HTMLButtonElement>('.mkt-table__sort-btn');
      if (sortBtn && thead.contains(sortBtn)) {
        const key = sortBtn.dataset.sortKey;
        const col = props.columns.find((c) => c.key === key);
        if (col) toggleSort(col);
        return;
      }
      if (props.onRowClick && !target.closest('input, button, a')) {
        const tr = target.closest<HTMLTableRowElement>('tbody > .mkt-table__tr');
        if (tr && tr.dataset.rowIndex !== undefined) {
          const idx = Number(tr.dataset.rowIndex);
          if (!Number.isNaN(idx) && idx < currentRows.length) {
            props.onRowClick(currentRows[idx], idx);
          }
        }
      }
    };

    const handleTableChange = (e: Event) => {
      const target = e.target instanceof HTMLInputElement ? e.target : null;
      if (!target || !target.classList.contains('mkt-table__checkbox')) return;
      if (target.dataset.selectAll !== undefined) {
        updateSelection(target.checked ? currentAllKeys : []);
        return;
      }
      const rowIdx = Number(target.dataset.rowIndex);
      if (Number.isNaN(rowIdx) || rowIdx >= currentAllKeys.length) return;
      const key = currentAllKeys[rowIdx];
      const next = new Set(activeSelected());
      if (target.checked) next.add(key);
      else next.delete(key);
      updateSelection(Array.from(next));
    };

    const handleTableKeyDown = (e: KeyboardEvent) => {
      if (!props.onRowClick || (e.key !== 'Enter' && e.key !== ' ')) return;
      const tr = e.target instanceof HTMLTableRowElement ? e.target : null;
      if (!tr || !tbody.contains(tr) || tr.dataset.rowIndex === undefined) return;
      e.preventDefault();
      const idx = Number(tr.dataset.rowIndex);
      if (!Number.isNaN(idx) && idx < currentRows.length) {
        props.onRowClick(currentRows[idx], idx);
      }
    };

    table.addEventListener('click', handleTableClick);
    table.addEventListener('change', handleTableChange);
    table.addEventListener('keydown', handleTableKeyDown);
    if (getCurrentScope()) {
      onCleanup(() => {
        table.removeEventListener('click', handleTableClick);
        table.removeEventListener('change', handleTableChange);
        table.removeEventListener('keydown', handleTableKeyDown);
      });
    }

    renderEffect(() => {
      const columns = props.columns;
      const rawData = props.data ?? [];
      const selectable = !!props.selectable;
      const loading = !!props.loading;
      const sortKey = activeSortBy();
      const sortDir = activeSortDir();
      const selected = new Set(activeSelected());

      // Client-side sort when uncontrolled (or when sortCompare is provided without external sorting)
      let rows = rawData;
      if (sortKey && !props.onSortChange) {
        const sortCol = columns.find((c) => c.key === sortKey);
        if (sortCol) {
          rows = [...rawData].sort((a, b) => {
            const cmp = sortCol.sortCompare
              ? sortCol.sortCompare(a, b)
              : defaultCompare(a[sortKey], b[sortKey]);
            return sortDir === 'asc' ? cmp : -cmp;
          });
        }
      }
      currentRows = rows;
      const allKeys = rows.map((r, i) => resolveKey(r, i));
      currentAllKeys = allKeys;

      // ── Header ──
      thead.replaceChildren();
      const headRow = document.createElement('tr');
      headRow.className = mergeClasses(props.classNames?.tr);

      if (selectable) {
        const selTh = document.createElement('th');
        selTh.className = mergeClasses('mkt-table__th', 'mkt-table__select-cell', props.classNames?.th);
        selTh.scope = 'col';
        const selectedCount = allKeys.filter((k) => selected.has(k)).length;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'mkt-table__checkbox';
        cb.dataset.selectAll = '';
        cb.setAttribute('aria-label', 'Select all rows');
        cb.checked = allKeys.length > 0 && selectedCount === allKeys.length;
        cb.indeterminate = selectedCount > 0 && selectedCount < allKeys.length;
        cb.disabled = allKeys.length === 0 || loading;
        selTh.appendChild(cb);
        headRow.appendChild(selTh);
      }

      columns.forEach((col) => {
        const th = document.createElement('th');
        th.className = mergeClasses('mkt-table__th', props.classNames?.th);
        th.scope = 'col';
        if (col.width) th.style.width = col.width;
        if (col.align) th.style.textAlign = col.align;

        if (col.sortable) {
          const isSorted = sortKey === col.key;
          th.setAttribute('aria-sort', isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mkt-table__sort-btn';
          btn.dataset.sortKey = col.key;
          btn.appendChild(document.createTextNode(col.title ?? ''));
          const icon = document.createElement('span');
          icon.className = 'mkt-table__sort-icon';
          icon.setAttribute('aria-hidden', 'true');
          icon.textContent = isSorted ? (sortDir === 'asc' ? '▲' : '▼') : '↕';
          btn.appendChild(icon);
          th.appendChild(btn);
        } else {
          th.textContent = col.title ?? '';
        }

        headRow.appendChild(th);
      });
      thead.appendChild(headRow);

      // ── Body ──
      tbody.replaceChildren();
      const colSpan = columns.length + (selectable ? 1 : 0);

      if (loading) {
        const count = props.loadingRows ?? 4;
        for (let i = 0; i < count; i++) {
          const tr = document.createElement('tr');
          tr.className = mergeClasses('mkt-table__tr', props.classNames?.tr);
          for (let c = 0; c < colSpan; c++) {
            const td = document.createElement('td');
            td.className = mergeClasses('mkt-table__td', props.classNames?.td);
            const bar = document.createElement('span');
            bar.className = 'mkt-table__skeleton-bar';
            bar.setAttribute('aria-hidden', 'true');
            td.appendChild(bar);
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
        return;
      }

      if (rows.length === 0 && props.emptyState != null) {
        const tr = document.createElement('tr');
        tr.className = 'mkt-table__empty-row';
        const td = document.createElement('td');
        td.colSpan = Math.max(1, colSpan);
        td.className = mergeClasses('mkt-table__td', 'mkt-table__empty', props.classNames?.empty);
        if (props.emptyState instanceof Node) td.appendChild(props.emptyState);
        else td.textContent = String(props.emptyState);
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }

      const onRowClick = props.onRowClick;
      rows.forEach((row, rowIndex) => {
        const tr = document.createElement('tr');
        tr.className = mergeClasses('mkt-table__tr', props.classNames?.tr);
        tr.dataset.rowIndex = String(rowIndex);
        const key = allKeys[rowIndex];
        const isRowSelected = selectable && selected.has(key);
        if (isRowSelected) tr.dataset.selected = '';

        if (onRowClick) {
          tr.dataset.clickable = '';
          tr.tabIndex = 0;
        }

        if (selectable) {
          const td = document.createElement('td');
          td.className = mergeClasses('mkt-table__td', 'mkt-table__select-cell', props.classNames?.td);
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'mkt-table__checkbox';
          cb.dataset.rowIndex = String(rowIndex);
          cb.setAttribute('aria-label', `Select row ${rowIndex + 1}`);
          cb.checked = isRowSelected;
          td.appendChild(cb);
          tr.appendChild(td);
        }

        columns.forEach((col) => {
          const td = document.createElement('td');
          td.className = mergeClasses('mkt-table__td', props.classNames?.td);
          if (col.align) td.style.textAlign = col.align;

          if (col.render) {
            const content = col.render(row, rowIndex);
            if (content instanceof Node) td.appendChild(content);
            else td.textContent = String(content);
          } else {
            td.textContent = String(row[col.key] ?? '');
          }

          tr.appendChild(td);
        });

        tbody.appendChild(tr);
      });
    });

    assignRef(props.ref, wrapper);
  });
}
