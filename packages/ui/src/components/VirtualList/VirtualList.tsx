import {
  createScope,
  effect,
  getCurrentScope,
  renderEffect,
  runWithOwner,
  untrack,
  type Scope,
} from '@mikata/reactivity';
import { _clientOnly, _withoutHydration, adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { useDirection } from '../../theme';
import { createVirtualizer } from './virtualizer';
import { assignRef } from '../../utils/merge-refs';
import type { VirtualListProps } from './VirtualList.types';
import './VirtualList.css';

/**
 * VirtualList - thin component wrapper over `createVirtualizer`. For more
 * control (programmatic scrolling, custom layouts), use the virtualizer
 * directly with your own scroll container.
 */
export function VirtualList<T>(userProps: VirtualListProps<T>): HTMLElement {
  const props = useProps<VirtualListProps<T>>('VirtualList', userProps);

  const data = props.data;
  const itemSize = props.itemSize;
  const renderItem = props.renderItem;
  const overscan = props.overscan ?? 3;
  const orientation = props.orientation ?? 'vertical';
  const horizontal = orientation === 'horizontal';
  const direction = useDirection();

  return adoptElement<HTMLElement>('div', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-virtual-list', props.class, props.classNames?.root);
    });
    root.dataset.orientation = orientation;
    renderEffect(() => {
      const size = props.size;
      if (size == null) {
        if (horizontal) root.style.width = '';
        else root.style.height = '';
      } else if (horizontal) {
        root.style.width = `${size}px`;
      } else {
        root.style.height = `${size}px`;
      }
    });

    adoptElement<HTMLDivElement>('div', (inner) => {
      renderEffect(() => {
        inner.className = mergeClasses('mkt-virtual-list__inner', props.classNames?.inner);
      });
      inner.setAttribute('role', 'list');

      const virtualizer = createVirtualizer({
        count: data.length,
        itemSize,
        overscan,
        scrollElement: root,
        orientation,
      });

      // Rows depend on scroll position, so the effect below creates and
      // removes them.
      // Each row owns a scope so whatever `renderItem` creates is disposed
      // when the row scrolls out, not kept until the list unmounts.
      const nodeCache = new Map<number, { el: HTMLElement; scope: Scope }>();
      const owner = getCurrentScope();

      effect(() => {
        const total = virtualizer.totalSize();
        if (horizontal) { inner.style.width = `${total}px`; inner.style.height = '100%'; }
        else { inner.style.height = `${total}px`; inner.style.width = '100%'; }
      });

      const createRow = (index: number): { el: HTMLElement; scope: Scope } => {
        const el = document.createElement('div');
        el.setAttribute('role', 'listitem');
        el.setAttribute('aria-setsize', String(data.length));
        el.setAttribute('aria-posinset', String(index + 1));
        const scope = createScope(() => {
          renderEffect(() => {
            el.className = mergeClasses('mkt-virtual-list__item', props.classNames?.item);
          });
          el.dataset.index = String(index);
          el.appendChild(_withoutHydration(() => renderItem(data[index], index)));
        });
        // The server can't know which rows fit.
        _clientOnly(el);
        inner.appendChild(el);
        return { el, scope };
      };

      effect(() => {
        const items = virtualizer.virtualItems();
        // Rows outlive this run and must not subscribe it: build them
        // untracked, under the list's owner.
        untrack(() => runWithOwner(owner, () => updateRows(items)));
      });

      function updateRows(items: ReturnType<typeof virtualizer.virtualItems>): void {
        const visibleIndexes = new Set(items.map((i) => i.index));

        for (const [idx, row] of nodeCache) {
          if (!visibleIndexes.has(idx)) {
            row.el.remove();
            row.scope.dispose();
            nodeCache.delete(idx);
          }
        }

        for (const item of items) {
          let row = nodeCache.get(item.index);
          if (!row) {
            row = createRow(item.index);
            nodeCache.set(item.index, row);
          }
          const el = row.el;
          if (horizontal) {
            const sign = direction() === 'rtl' ? -1 : 1;
            el.style.transform = `translateX(${sign * item.start}px)`;
            el.style.width = `${item.size}px`;
          } else {
            el.style.transform = `translateY(${item.start}px)`;
            el.style.height = `${item.size}px`;
            el.style.width = '100%';
          }
        }
      }
    });

    assignRef(props.ref, root);
  });
}
