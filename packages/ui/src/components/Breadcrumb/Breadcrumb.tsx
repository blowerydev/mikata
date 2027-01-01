import { getCurrentScope, onCleanup, renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { BreadcrumbProps } from './Breadcrumb.types';
import { useProps } from '../../theme/component-defaults';
import './Breadcrumb.css';

export function Breadcrumb(userProps: BreadcrumbProps): HTMLElement {
  const props = useProps<BreadcrumbProps>('Breadcrumb', userProps);

  // `items` and `separator` are structural — re-rendering on item
  // changes would need keyed reconciliation. Pass a new items array
  // by remounting.
  const items = props.items;
  const separator = props.separator ?? '/';

  return adoptElement<HTMLElement>('nav', (nav) => {
    renderEffect(() => {
      nav.className = mergeClasses('mkt-breadcrumb', props.class, props.classNames?.root);
    });
    nav.setAttribute('aria-label', 'Breadcrumb');
    renderEffect(() => { nav.dataset.size = props.size ?? 'md'; });

    adoptElement<HTMLOListElement>('ol', (ol) => {
      ol.className = 'mkt-breadcrumb__list';

      items.forEach((item, index) => {
        const isLast = index === items.length - 1;
        adoptElement<HTMLLIElement>('li', (li) => {
          li.className = 'mkt-breadcrumb__li';

          adoptElement<HTMLElement>(item.href || item.onClick ? 'a' : 'span', (host) => {
            host.className = mergeClasses('mkt-breadcrumb__item', props.classNames?.item);
            if (item.href) host.setAttribute('href', item.href);
            if (item.onClick) {
              const onClick = (e: Event) => {
                e.preventDefault();
                item.onClick!();
              };
              host.addEventListener('click', onClick);
              if (getCurrentScope()) onCleanup(() => host.removeEventListener('click', onClick));
            }
            if (isLast) host.setAttribute('aria-current', 'page');
            appendChildren(host, () => item.label);
          });

          if (!isLast) {
            adoptElement<HTMLSpanElement>('span', (sep) => {
              sep.className = mergeClasses('mkt-breadcrumb__separator', props.classNames?.separator);
              sep.setAttribute('aria-hidden', 'true');
              sep.textContent = separator;
            });
          }
        });
      });
    });

    assignRef(props.ref, nav);
  });
}
