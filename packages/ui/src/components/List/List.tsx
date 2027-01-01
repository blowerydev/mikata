import { getCurrentScope, renderEffect } from '@mikata/reactivity';
import { adoptElement, createContext, inject, provide } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { ListProps, ListItemProps } from './List.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './List.css';

/** The list's `icon`, for items without their own: a new copy for each item. */
const ListIconContext = createContext<{ render: () => Node; class: () => string } | null>(null);

export function ListItem(userProps: ListItemProps = {}): HTMLLIElement {
  const props = useProps<ListItemProps>('ListItem', userProps);

  const listIcon = inject(ListIconContext);
  const icon = props.icon;

  return adoptElement<HTMLLIElement>('li', (li) => {
    renderEffect(() => {
      li.className = mergeClasses('mkt-list__item', props.class);
    });

    if (icon || listIcon) {
      li.dataset.withIcon = '';
      adoptElement<HTMLSpanElement>('span', (iconWrap) => {
        iconWrap.className = icon ? 'mkt-list__item-icon' : listIcon!.class();
        appendChildren(iconWrap, () => icon ?? listIcon!.render());
      });
    }

    adoptElement<HTMLSpanElement>('span', (body) => {
      body.className = 'mkt-list__item-body';
      appendChildren(body, () => props.children);
    });

    assignRef(props.ref, li);
  });
}

export function List(userProps: ListProps = {}): HTMLElement {
  const props = useProps<ListProps>('List', userProps);

  const type = props.type ?? 'unordered';
  const icon = props.icon;
  const renderIcon = () => (typeof icon === 'function' ? icon() : icon!.cloneNode(true));
  const iconClass = () => mergeClasses('mkt-list__item-icon', props.classNames?.itemIcon);
  // Always provided, so a nested list does not take its parent's icon.
  if (getCurrentScope()) {
    provide(ListIconContext, icon ? { render: renderIcon, class: iconClass } : null);
  }

  return adoptElement<HTMLElement>(type === 'ordered' ? 'ol' : 'ul', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-list', props.class, props.classNames?.root);
    });
    renderEffect(() => { el.dataset.size = props.size ?? 'md'; });
    renderEffect(() => {
      if (props.spacing) el.dataset.spacing = props.spacing;
      else delete el.dataset.spacing;
    });
    renderEffect(() => {
      if (props.center) el.dataset.center = '';
      else delete el.dataset.center;
    });
    if (icon) el.dataset.customIcon = '';
    renderEffect(() => {
      if (props.withPadding) el.dataset.withPadding = '';
      else delete el.dataset.withPadding;
    });

    appendChildren(el, () => {
      const children = props.children;
      if (!children) return null;
      const arr = Array.isArray(children) ? children : [children];
      for (const child of arr as Element[]) {
        // `ListItem` adds the icon itself; this is for plain `<li>` children.
        // Hydration may have taken the server's icon out, but not the attribute.
        const first = child?.firstChild as Element | null | undefined;
        const hasIcon = first?.tagName === 'SPAN' && first.className.startsWith('mkt-list__item-icon');
        if (icon && child?.tagName === 'LI' && !hasIcon) {
          child.setAttribute('data-with-icon', '');
          const iconWrap = document.createElement('span');
          iconWrap.className = iconClass();
          iconWrap.appendChild(renderIcon());
          child.insertBefore(iconWrap, child.firstChild);
        }
      }
      return arr;
    });

    assignRef(props.ref, el);
  });
}

List.Item = ListItem;
