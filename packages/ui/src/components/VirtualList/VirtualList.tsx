import {
  createScope,
  effect,
  getCurrentScope,
  renderEffect,
  runWithOwner,
  untrack,
  type Scope,
} from '@mikata/reactivity';
import { _mergeProps, adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { useComponentDefaults } from '../../theme/component-defaults';
import { createVirtualizer } from './virtualizer';
import type { VirtualListProps } from './VirtualList.types';
import './VirtualList.css';

/**
 * VirtualList - thin component wrapper over `createVirtualizer`. For more
 * control (programmatic scrolling, custom layouts), use the virtualizer
 * directly with your own scroll container.
 */
export function VirtualList<T>(userProps: VirtualListProps<T>): HTMLElement {
  const props = _mergeProps(
    useComponentDefaults<VirtualListProps<T>>('VirtualList') as unknown as Record<string, unknown>,
    userProps as unknown as Record<string, unknown>,
  ) as unknown as VirtualListProps<T>;

  const data = props.data;
  const itemSize = props.itemSize;
  const renderItem = props.renderItem;
  const overscan = props.overscan ?? 3;
  const orientation = props.orientation ?? 'vertical';
  const horizontal = orientation === 'horizontal';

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

      const virtualizer = createVirtualizer({
        count: data.length,
        itemSize,
        overscan,
        scrollElement: root,
        orientation,
      });

      // Virtualized <div> item nodes are dynamic client-only content —
      // they depend on scroll position. Any SSR-rendered children get
      // overwritten by the effect below as it populates/removes nodes.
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
        const scope = createScope(() => {
          renderEffect(() => {
            el.className = mergeClasses('mkt-virtual-list__item', props.classNames?.item);
          });
          el.dataset.index = String(index);
          el.appendChild(renderItem(data[index], index));
        });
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
            el.style.transform = `translateX(${item.start}px)`;
            el.style.width = `${item.size}px`;
          } else {
            el.style.transform = `translateY(${item.start}px)`;
            el.style.height = `${item.size}px`;
            el.style.width = '100%';
          }
        }
      }
    });

    const ref = props.ref;
    if (ref) {
      if (typeof ref === 'function') ref(root);
      else (ref as { current: HTMLElement | null }).current = root;
    }
  });
}
