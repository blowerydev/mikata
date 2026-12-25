import { renderEffect } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import type { VisuallyHiddenProps } from './VisuallyHidden.types';
import { useProps } from '../../theme/component-defaults';
import { appendChildren } from '../../utils/append-children';
import './VisuallyHidden.css';

export function VisuallyHidden(userProps: VisuallyHiddenProps = {}): HTMLElement {
  const props = useProps<VisuallyHiddenProps>('VisuallyHidden', userProps);

  return adoptElement<HTMLElement>('span', (el) => {
    renderEffect(() => {
      el.className = mergeClasses('mkt-visually-hidden', props.class);
    });

    const children = props.children;
    if (children != null) {
      if (typeof children === 'string') {
        if (el.textContent !== children) el.textContent = children;
      } else {
        appendChildren(el, children);
      }
    }

    assignRef(props.ref, el);
  });
}
