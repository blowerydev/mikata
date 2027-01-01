import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { useProps } from '../../theme/component-defaults';
import { assignRef } from '../../utils/merge-refs';
import type { TitleProps } from './Title.types';
import './Title.css';

export function Title(userProps: TitleProps = {}): HTMLElement {
  const props = useProps<TitleProps>('Title', userProps);

  // `order` is read once: the HTML tag is fixed at setup.
  const order = props.order ?? 1;
  return adoptElement<HTMLElement>(`h${order}`, (el) => {
    el.dataset.order = String(order);
    renderEffect(() => {
      el.className = mergeClasses('mkt-title', props.class);
    });

    appendChildren(el, () => props.children);

    assignRef(props.ref, el);
  });
}
