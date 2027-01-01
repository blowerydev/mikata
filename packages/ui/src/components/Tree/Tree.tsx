import { createIcon, ChevronRight } from '../../internal/icons';
import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { useDirection } from '../../theme';
import { assignRef } from '../../utils/merge-refs';
import type { TreeProps, TreeNode } from './Tree.types';
import { useProps } from '../../theme/component-defaults';
import './Tree.css';

export function Tree(userProps: TreeProps): HTMLElement {
  const props = useProps<TreeProps>('Tree', userProps);
  const direction = useDirection();

  const data = props.data;
  const expanded = new Set<string>(props.defaultExpanded ?? []);

  return adoptElement<HTMLElement>('ul', (root) => {
    renderEffect(() => {
      root.className = mergeClasses('mkt-tree', props.class, props.classNames?.root);
    });
    root.setAttribute('role', 'tree');

    function renderNode(node: TreeNode, level: number): void {
      adoptElement<HTMLLIElement>('li', (li) => {
        const hasChildren = !!(node.children && node.children.length);
        const open = expanded.has(node.value);
        li.className = mergeClasses('mkt-tree__node', props.classNames?.node);
        li.setAttribute('role', 'treeitem');
        li.tabIndex = -1;
        if (hasChildren) li.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (props.selected === node.value) li.dataset.selected = '';
        li.style.setProperty('--_tree-level', String(level));

        let expander!: HTMLSpanElement;
        const label = adoptElement<HTMLDivElement>('div', (label) => {
          label.className = mergeClasses('mkt-tree__node-label', props.classNames?.nodeLabel);
          expander = adoptElement<HTMLSpanElement>('span', (expander) => {
            expander.className = mergeClasses('mkt-tree__expander', props.classNames?.expander);
            if (!hasChildren) return;
            if (!expander.firstChild) expander.appendChild(createIcon(ChevronRight, { size: 12 }));
            if (open) expander.dataset.open = '';
          });
          adoptElement<HTMLSpanElement>('span', (text) => {
            text.className = 'mkt-tree__node-text';
            appendChildren(text, () => node.label);
          });
        });

        const childrenEl = adoptElement<HTMLUListElement>('ul', (childrenEl) => {
          childrenEl.className = mergeClasses('mkt-tree__node-children', props.classNames?.nodeChildren);
          childrenEl.setAttribute('role', 'group');
          childrenEl.style.display = open ? '' : 'none';
          node.children?.forEach((child) => renderNode(child, level + 1));
        });

        const toggle = () => {
          if (!hasChildren) return;
          const opens = !expanded.has(node.value);
          if (opens) expanded.add(node.value);
          else expanded.delete(node.value);
          li.setAttribute('aria-expanded', opens ? 'true' : 'false');
          if (opens) expander.dataset.open = '';
          else delete expander.dataset.open;
          childrenEl.style.display = opens ? '' : 'none';
        };
        attachHandlers(li, label, node, hasChildren, toggle);
      });
    }

    function attachHandlers(
      item: HTMLElement,
      label: HTMLElement,
      node: TreeNode,
      hasChildren: boolean,
      toggle: () => void,
    ) {
      label.addEventListener('click', () => {
        focusItem(item);
        if (hasChildren) toggle();
        props.onSelect?.(node.value, node);
      });
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          if (hasChildren) toggle();
          props.onSelect?.(node.value, node);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          focusSibling(item, 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          focusSibling(item, -1);
        } else if (e.key === 'Home') {
          e.preventDefault();
          e.stopPropagation();
          focusItem(visibleItems()[0]);
        } else if (e.key === 'End') {
          e.preventDefault();
          e.stopPropagation();
          const items = visibleItems();
          focusItem(items[items.length - 1]);
        } else {
          const isRtl = direction() === 'rtl';
          const expandKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
          const collapseKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
          if (e.key === expandKey && hasChildren && !expanded.has(node.value)) {
            e.preventDefault();
            e.stopPropagation();
            toggle();
            syncTabStop();
          } else if (e.key === collapseKey && hasChildren && expanded.has(node.value)) {
            e.preventDefault();
            e.stopPropagation();
            toggle();
            syncTabStop();
          }
        }
      });
    }

    function visibleItems(): HTMLElement[] {
      return Array.from(root.querySelectorAll<HTMLElement>('li.mkt-tree__node')).filter((item) => {
        let cur: HTMLElement | null = item;
        while (cur && cur !== root) {
          if (cur.style.display === 'none') return false;
          cur = cur.parentElement;
        }
        return true;
      });
    }

    function syncTabStop(): void {
      const items = visibleItems();
      if (!items.length) return;
      const current = items.includes(document.activeElement as HTMLElement)
        ? document.activeElement as HTMLElement
        : items.find((item) => item.dataset.selected !== undefined) ?? items[0];
      for (const item of items) item.tabIndex = item === current ? 0 : -1;
    }

    function focusItem(item: HTMLElement | undefined): void {
      if (!item) return;
      for (const other of visibleItems()) other.tabIndex = other === item ? 0 : -1;
      item.focus();
    }

    function focusSibling(item: HTMLElement, delta: number): void {
      const items = visibleItems();
      const index = items.indexOf(item);
      if (index < 0) return;
      focusItem(items[(index + delta + items.length) % items.length]);
    }

    data.forEach((node) => renderNode(node, 0));
    syncTabStop();

    assignRef(props.ref, root);
  });
}
